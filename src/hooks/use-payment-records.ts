import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

export interface PaymentRecord {
  id: string;
  invoice_id: string;
  tenant_id: string;
  amount: number;
  payment_date: string;
  payment_method: string | null;
  notes: string | null;
  zoho_payment_id: string | null;
  zoho_synced_at: string | null;
  zoho_sync_status: string | null;
  zoho_sync_error: string | null;
  created_at: string;
}

export function usePaymentRecords(invoiceId: string | null) {
  return useQuery({
    queryKey: ["payment-records", invoiceId],
    queryFn: async () => {
      if (!invoiceId) return [];
      const { data, error } = await supabase
        .from("payment_records" as any)
        .select("*")
        .eq("invoice_id", invoiceId)
        .order("payment_date", { ascending: true });
      if (error) throw error;
      return (data || []) as unknown as PaymentRecord[];
    },
    enabled: !!invoiceId,
  });
}

export function useCreatePaymentRecord() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();

  return useMutation({
    mutationFn: async (record: {
      invoice_id: string;
      amount: number;
      payment_date: string;
      payment_method?: string | null;
      notes?: string | null;
    }) => {
      const { data, error } = await supabase
        .from("payment_records" as any)
        .insert({
          ...record,
          tenant_id: tenantId,
        } as any)
        .select()
        .single();
      if (error) throw error;
      return data as unknown as PaymentRecord;
    },
    onSuccess: async (paymentRecord, variables) => {
      // Link payment to invoice items
      if (paymentRecord) {
        try {
          await linkPaymentToItems(
            variables.invoice_id,
            paymentRecord.id,
            variables.payment_date,
            variables.amount
          );
        } catch (e) {
          console.error("Failed to link payment to invoice items:", e);
        }
      }
      queryClient.invalidateQueries({ queryKey: ["payment-records", variables.invoice_id] });
      queryClient.invalidateQueries({ queryKey: ["invoice-items", variables.invoice_id] });
    },
  });
}

/**
 * Link a payment record to unpaid invoice_items rows.
 * Marks items as paid in order until the payment amount is exhausted.
 * If a payment only partially covers a line item, that item stays unpaid.
 */
async function linkPaymentToItems(
  invoiceId: string,
  paymentRecordId: string,
  paymentDate: string,
  paymentAmount: number
) {
  // Fetch unpaid items for this invoice, ordered by created_at
  const { data: items, error } = await supabase
    .from("invoice_items" as any)
    .select("id, total_amount, paid_at")
    .eq("invoice_id", invoiceId)
    .is("paid_at", null)
    .order("created_at", { ascending: true });

  if (error || !items || items.length === 0) return;

  let remaining = paymentAmount;

  for (const item of items as any[]) {
    if (remaining <= 0) break;
    const itemAmount = item.total_amount || 0;

    if (remaining >= itemAmount - 0.005) {
      // Fully covers this item
      await supabase
        .from("invoice_items" as any)
        .update({
          paid_at: paymentDate,
          paid_via_payment_id: paymentRecordId,
        } as any)
        .eq("id", item.id);
      remaining -= itemAmount;
    } else {
      // Partial — don't mark as paid, note it
      await supabase
        .from("invoice_items" as any)
        .update({
          // Leave paid_at null — partially covered
        } as any)
        .eq("id", item.id);
      break;
    }
  }
}
