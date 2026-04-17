import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Reservation } from "./use-reservations";
import { Client } from "./use-clients";
import { useTenant } from "@/contexts/TenantContext";
import { useZohoAutoSync } from "@/hooks/use-zoho-sync";

export type PaymentStatus = "pending" | "paid" | "partial" | "overdue" | "refunded";
export type InvoiceType = "rental" | "damage" | "fuel" | "settlement" | "sale";

export interface Invoice {
  id: string;
  invoice_number: string;
  reservation_id: string;
  client_id: string;
  subtotal: number;
  tax_amount: number | null;
  discount_amount: number | null;
  total_amount: number;
  amount_paid: number | null;
  payment_status: PaymentStatus;
  due_date: string | null;
  paid_at: string | null;
  paid_date: string | null;
  last_exported_at: string | null;
  export_hash: string | null;
  payment_method: string | null;
  notes: string | null;
  invoice_type: InvoiceType;
  deposit_received: number | null;
  deposit_applied: number | null;
  tenant_id: string | null;
  vehicle_id: string | null;
  zoho_invoice_id: string | null;
  zoho_sync_status: string | null;
  zoho_sync_error: string | null;
  zoho_synced_at: string | null;
  invoice_date: string | null;
  created_at: string;
  updated_at: string;
  reservations?: Reservation;
  clients?: Client;
}

export function getInvoiceBalance(invoice: Invoice): number {
  return Math.max(0, invoice.total_amount - (invoice.amount_paid || 0));
}

/**
 * Returns the overpaid amount for an invoice (positive number) or 0 if not overpaid.
 * An invoice is overpaid when the recorded amount_paid exceeds the invoice total.
 */
export function getInvoiceOverpayment(invoice: Pick<Invoice, "amount_paid" | "total_amount">): number {
  const paid = Number(invoice.amount_paid || 0);
  const total = Number(invoice.total_amount || 0);
  // Use a small tolerance to ignore rounding noise
  const diff = paid - total;
  return diff > 0.01 ? diff : 0;
}

export function isInvoiceOverpaid(invoice: Pick<Invoice, "amount_paid" | "total_amount">): boolean {
  return getInvoiceOverpayment(invoice) > 0;
}

export function useInvoices() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["invoices", tenantId],
    queryFn: async () => {
      let query = supabase
        .from("invoices")
        .select(`*, reservations(*, vehicles(*, car_models(*))), clients(*)`)
        .order("created_at", { ascending: false });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as Invoice[];
    },
  });
}

export function useInvoice(id: string) {
  return useQuery({
    queryKey: ["invoices", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invoices")
        .select(`*, reservations(*, vehicles(*, car_models(*))), clients(*)`)
        .eq("id", id)
        .single();
      if (error) throw error;
      return data as Invoice;
    },
    enabled: !!id,
  });
}

function generateInvoiceNumber(invoiceType?: string): string {
  const prefix = invoiceType === "settlement" ? "SET" : invoiceType === "sale" ? "SAL" : "INV";
  const year = new Date().getFullYear();
  const timestamp = Date.now().toString(36).toUpperCase().slice(-4);
  const random = Math.random().toString(36).substring(2, 5).toUpperCase();
  return `${prefix}-${year}-${timestamp}${random}`;
}

export function useCreateInvoice() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  const { syncInvoice, isConnected } = useZohoAutoSync();
  
  return useMutation({
    mutationFn: async (invoice: Omit<Invoice, "id" | "invoice_number" | "created_at" | "updated_at" | "reservations" | "clients" | "tenant_id" | "paid_date" | "last_exported_at" | "export_hash" | "zoho_invoice_id" | "zoho_sync_status" | "zoho_sync_error" | "zoho_synced_at" | "invoice_date" | "vehicle_id"> & { paid_date?: string | null; invoice_date?: string | null; vehicle_id?: string | null }) => {
      // Default due_date to 30 days from now if not provided
      const defaultDueDate = new Date();
      defaultDueDate.setDate(defaultDueDate.getDate() + 30);
      const dueDate = (invoice.due_date !== undefined && invoice.due_date !== null) ? invoice.due_date : defaultDueDate.toISOString().split("T")[0];

      // Non-rental invoices (settlement, damage, fuel) get invoice_date immediately
      // Rental invoices get invoice_date = null (set at check-in)
      const invoiceDate = invoice.invoice_type !== "rental"
        ? (invoice.invoice_date || new Date().toISOString().split("T")[0])
        : (invoice.invoice_date || null);

      const { data, error } = await supabase
        .from("invoices")
        .insert({ ...invoice, invoice_number: generateInvoiceNumber(invoice.invoice_type), tenant_id: tenantId, due_date: dueDate, paid_date: invoice.paid_date || (invoice.payment_status === "paid" ? new Date().toISOString().split("T")[0] : null), invoice_date: invoiceDate } as any)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-overview"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-revenue"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-comparison"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-bookings"] });
      // Auto-sync to Zoho only if invoice_date is set (non-rental or already activated)
      if (isConnected && data?.id && (data as any).invoice_date) {
        syncInvoice(data.id);
      }
    },
  });
}

export function useUpdateInvoice() {
  const queryClient = useQueryClient();
  const { syncInvoice, recordPayment, isConnected } = useZohoAutoSync();

  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Omit<Invoice, "reservations" | "clients">> & { id: string }) => {
      // Auto-set amount_paid to total when marking as paid (safety net)
      if (updates.payment_status === "paid" && (updates.amount_paid === undefined || updates.amount_paid === 0)) {
        const { data: existing } = await supabase.from("invoices").select("total_amount, paid_date").eq("id", id).single();
        if (existing) {
          if (updates.amount_paid === undefined || updates.amount_paid === 0) {
            updates.amount_paid = existing.total_amount;
          }
          if (updates.paid_date === undefined && !existing.paid_date) {
            updates.paid_date = new Date().toISOString().split("T")[0];
          }
        }
      }
      // Auto-set paid_date when marking as paid if not already provided
      if (updates.payment_status === "paid" && updates.paid_date === undefined) {
        const { data: existing } = await supabase.from("invoices").select("paid_date").eq("id", id).single();
        if (!existing?.paid_date) {
          updates.paid_date = new Date().toISOString().split("T")[0];
        }
      }
      // Auto-reset amount_paid when marking as pending
      if (updates.payment_status === "pending" && updates.amount_paid === undefined) {
        updates.amount_paid = 0;
      }
      // Clear paid_date when status moves away from paid (caller must explicitly pass null)
      const { zoho_sync_status, ...dbUpdates } = updates as any;
      const finalUpdates = zoho_sync_status ? { ...dbUpdates, zoho_sync_status } : dbUpdates;
      const { data, error } = await supabase.from("invoices").update(finalUpdates).eq("id", id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      if (data?.id) queryClient.invalidateQueries({ queryKey: ["invoices", data.id] });
      queryClient.invalidateQueries({ queryKey: ["analytics-overview"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-revenue"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-comparison"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-bookings"] });
      // Auto-sync updated invoice to Zoho — single call only
      // The zoho-sync-invoice edge function already handles payment recording internally,
      // so we only need to call syncInvoice (never both syncInvoice + recordPayment).
      if (isConnected && data?.id && ((data as any).invoice_date || data.zoho_invoice_id)) {
        syncInvoice(data.id);
      }
    },
  });
}

export function useDeleteInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("invoices").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-overview"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-revenue"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-comparison"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-bookings"] });
    },
  });
}
