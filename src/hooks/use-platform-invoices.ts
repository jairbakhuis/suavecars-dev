import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export function useSendPlatformInvoiceEmail() {
  return useMutation({
    mutationFn: async (invoice_id: string) => {
      const { data, error } = await supabase.functions.invoke("send-platform-invoice", {
        body: { invoice_id },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (_data, _vars) => {
      toast.success("Invoice email sent successfully");
    },
    onError: (error: Error) => {
      toast.error(`Failed to send email: ${error.message}`);
    },
  });
}

export function usePlatformInvoices() {
  return useQuery({
    queryKey: ["platform-invoices"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("platform_invoices")
        .select("*, tenants(name, slug, billing_currency)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

// Get unit price based on currency
export function getUnitPrice(currency: string = "USD"): number {
  return currency === "XCG" ? 10 : 5.60;
}

export function formatInvoiceAmount(amount: number, currency: string = "USD"): string {
  if (currency === "XCG") {
    return `${amount.toFixed(2)} XCG`;
  }
  return `$${amount.toFixed(2)} USD`;
}

interface GenerateInvoiceInput {
  tenant_id: string;
  billing_period_start: string;
  billing_period_end: string;
  marketing_label?: string;
  marketing_amount?: number;
  vehicle_count_override?: number;
}

export function useGeneratePlatformInvoice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: GenerateInvoiceInput) => {
      // Get tenant's billing currency
      const { data: tenantData } = await supabase
        .from("tenants")
        .select("billing_currency")
        .eq("id", input.tenant_id)
        .single();

      const currency = (tenantData as any)?.billing_currency || "USD";

      // Try to get peak vehicle count from snapshots for the billing period
      const { data: snapshots } = await supabase
        .from("tenant_vehicle_snapshots")
        .select("vehicle_count")
        .eq("tenant_id", input.tenant_id)
        .gte("snapshot_date", input.billing_period_start)
        .lte("snapshot_date", input.billing_period_end);

      let vehicleCount = 0;
      if (snapshots && snapshots.length > 0) {
        // Use peak (max) vehicle count from the period
        vehicleCount = Math.max(...snapshots.map((s: { vehicle_count: number }) => s.vehicle_count));
      } else {
        // Fallback to live count if no snapshots exist (first month)
        const { count } = await supabase
          .from("vehicles")
          .select("*", { count: "exact", head: true })
          .eq("tenant_id", input.tenant_id);
        vehicleCount = count || 0;
      }

      const unitPrice = getUnitPrice(currency);
      const vehicleSubtotal = vehicleCount * unitPrice;
      const marketingAmount = input.marketing_amount || 0;
      const subtotal = vehicleSubtotal + marketingAmount;
      const taxAmount = 0;
      const totalAmount = subtotal + taxAmount;

      // Generate invoice number
      const invoiceNumber = `PLT-${Date.now().toString(36).toUpperCase()}`;

      // Build notes with marketing info
      const notes = input.marketing_label
        ? `Services: Vehicle hosting (${vehicleCount} × ${formatInvoiceAmount(unitPrice, currency)}), ${input.marketing_label} (${formatInvoiceAmount(marketingAmount, "XCG")})`
        : null;

      const { data, error } = await supabase
        .from("platform_invoices")
        .insert({
          tenant_id: input.tenant_id,
          invoice_number: invoiceNumber,
          vehicle_count: vehicleCount,
          unit_price: unitPrice,
          subtotal,
          tax_amount: taxAmount,
          total_amount: totalAmount,
          billing_period_start: input.billing_period_start,
          billing_period_end: input.billing_period_end,
          currency,
          notes,
        } as any)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: ["platform-invoices"] });
      toast.success("Invoice generated");
      // Auto-send email to tenant's billing_email
      if (data?.id) {
        try {
          const result = await supabase.functions.invoke("send-platform-invoice", {
            body: { invoice_id: data.id },
          });
          if (result.error || result.data?.error) {
            toast.warning("Invoice created but email could not be sent. Use 'Send Email' to retry.");
          } else {
            toast.success("Invoice email sent to tenant");
          }
        } catch {
          toast.warning("Invoice created but email could not be sent. Use 'Send Email' to retry.");
        }
      }
    },
    onError: (error: Error) => {
      toast.error(`Failed to generate invoice: ${error.message}`);
    },
  });
}

export function useUpdatePlatformInvoiceStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, payment_status, paid_at }: { id: string; payment_status: string; paid_at?: string | null }) => {
      const { data, error } = await supabase
        .from("platform_invoices")
        .update({ 
          payment_status: payment_status as any,
          paid_at: paid_at || null,
        })
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["platform-invoices"] });
      toast.success("Invoice status updated");
    },
    onError: (error: Error) => {
      toast.error(`Failed to update invoice: ${error.message}`);
    },
  });
}

export function useDeletePlatformInvoice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("platform_invoices").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["platform-invoices"] });
      toast.success("Invoice deleted");
    },
    onError: (error: Error) => {
      toast.error(`Failed to delete invoice: ${error.message}`);
    },
  });
}
