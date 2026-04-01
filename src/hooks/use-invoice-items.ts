import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

export type InvoiceItemLineType = "rental" | "extra" | "discount" | "tax" | "deposit" | "fee" | "other";

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  tenant_id: string;
  description: string;
  quantity: number;
  unit_amount: number;
  total_amount: number;
  line_type: InvoiceItemLineType;
  is_taxable: boolean;
  paid_at: string | null;
  paid_via_payment_id: string | null;
  created_at: string;
}

export function useInvoiceItems(invoiceId: string | null | undefined) {
  return useQuery({
    queryKey: ["invoice-items", invoiceId],
    queryFn: async () => {
      if (!invoiceId) return [];
      const { data, error } = await supabase
        .from("invoice_items" as any)
        .select("*")
        .eq("invoice_id", invoiceId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as unknown as InvoiceItem[];
    },
    enabled: !!invoiceId,
  });
}

export function useSaveInvoiceItems() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();

  return useMutation({
    mutationFn: async ({
      invoiceId,
      items,
    }: {
      invoiceId: string;
      items: Omit<InvoiceItem, "id" | "invoice_id" | "tenant_id" | "created_at" | "paid_at" | "paid_via_payment_id">[];
    }) => {
      if (!tenantId) throw new Error("No tenant");

      // Delete existing items for this invoice
      await supabase
        .from("invoice_items" as any)
        .delete()
        .eq("invoice_id", invoiceId);

      // Insert fresh rows
      if (items.length > 0) {
        const rows = items.map((item) => ({
          invoice_id: invoiceId,
          tenant_id: tenantId,
          description: item.description,
          quantity: item.quantity,
          unit_amount: item.unit_amount,
          total_amount: item.total_amount,
          line_type: item.line_type,
        }));
        const { error } = await supabase
          .from("invoice_items" as any)
          .insert(rows as any);
        if (error) throw error;
      }
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["invoice-items", variables.invoiceId] });
    },
  });
}

/**
 * Build a human-readable notes backup string from line items.
 * Format: "Description: $amount" one per line.
 */
export function buildNotesFromItems(
  items: { description: string; total_amount: number }[]
): string {
  return items
    .filter((i) => i.description?.trim())
    .map((i) => `${i.description.trim()}: ${i.total_amount.toFixed(2)}`)
    .join("; ");
}

/**
 * Insert invoice items right after an invoice is created.
 * Used by mutation hooks that create invoices.
 */
export async function insertInvoiceItems(
  invoiceId: string,
  tenantId: string,
  items: Omit<InvoiceItem, "id" | "invoice_id" | "tenant_id" | "created_at" | "paid_at" | "paid_via_payment_id">[]
) {
  if (items.length === 0) return;
  const rows = items.map((item) => ({
    invoice_id: invoiceId,
    tenant_id: tenantId,
    description: item.description,
    quantity: item.quantity,
    unit_amount: item.unit_amount,
    total_amount: item.total_amount,
    line_type: item.line_type,
  }));
  const { error } = await supabase
    .from("invoice_items" as any)
    .insert(rows as any);
  if (error) console.error("Failed to insert invoice items:", error);
}
