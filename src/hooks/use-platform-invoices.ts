import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export function usePlatformInvoices() {
  return useQuery({
    queryKey: ["platform-invoices"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("platform_invoices")
        .select("*, tenants(name, slug)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

// Pricing tiers
export function getUnitPrice(vehicleCount: number): number {
  if (vehicleCount <= 10) return 5.60;
  if (vehicleCount <= 25) return 5.30;
  if (vehicleCount <= 50) return 5.00;
  return 4.75;
}

interface GenerateInvoiceInput {
  tenant_id: string;
  billing_period_start: string;
  billing_period_end: string;
}

export function useGeneratePlatformInvoice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: GenerateInvoiceInput) => {
      // Get vehicle count for tenant
      const { count } = await supabase
        .from("vehicles")
        .select("*", { count: "exact", head: true })
        .eq("tenant_id", input.tenant_id);

      const vehicleCount = count || 0;
      const unitPrice = getUnitPrice(vehicleCount);
      const subtotal = vehicleCount * unitPrice;
      const taxAmount = 0; // Can be configured later
      const totalAmount = subtotal + taxAmount;

      // Generate invoice number
      const invoiceNumber = `PLT-${Date.now().toString(36).toUpperCase()}`;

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
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["platform-invoices"] });
      toast.success("Invoice generated");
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
