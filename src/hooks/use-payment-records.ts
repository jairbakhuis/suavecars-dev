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
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["payment-records", variables.invoice_id] });
    },
  });
}
