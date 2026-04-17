import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { toast } from "sonner";

interface ZohoStatus {
  connected: boolean;
  organization_id?: string;
  connected_at?: string;
  last_sync_at?: string;
  region?: string;
}

export function useZohoStatus() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["zoho-status", tenantId],
    queryFn: async () => {
      if (!tenantId) return { connected: false } as ZohoStatus;
      const { data, error } = await supabase.functions.invoke("zoho-token-refresh", {
        body: { tenantId, action: "status" },
      });
      if (error) throw error;
      return data as ZohoStatus;
    },
    enabled: !!tenantId,
    staleTime: 5 * 60 * 1000,
  });
}

export function useSyncInvoiceToZoho() {
  const { tenantId } = useTenant();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (invoiceId: string) => {
      const { data, error } = await supabase.functions.invoke("zoho-sync-invoice", {
        body: { tenantId, invoiceId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      toast.success("Invoice synced to Zoho Books");
    },
    onError: (err: Error) => {
      if (err.message?.includes("not connected") || err.message?.includes("expired")) {
        toast.error("Zoho Books is not connected. Go to Settings → Integrations to connect.");
      } else {
        toast.error(`Sync failed: ${err.message}`);
      }
    },
  });
}

export function useSyncContactToZoho() {
  const { tenantId } = useTenant();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (clientId: string) => {
      const { data, error } = await supabase.functions.invoke("zoho-sync-contact", {
        body: { tenantId, clientId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      toast.success("Contact synced to Zoho Books");
    },
    onError: (err: Error) => {
      if (err.message?.includes("not connected") || err.message?.includes("expired")) {
        toast.error("Zoho Books is not connected. Go to Settings → Integrations to connect.");
      } else {
        toast.error(`Sync failed: ${err.message}`);
      }
    },
  });
}

export function useRecordPaymentToZoho() {
  const { tenantId } = useTenant();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (invoiceId: string) => {
      const { data, error } = await supabase.functions.invoke("zoho-record-payment", {
        body: { tenantId, invoiceId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
    },
    onError: (err: Error) => {
      console.warn("Zoho payment recording failed (non-blocking):", err.message);
    },
  });
}

/**
 * Sync an individual payment record to Zoho Books.
 */
export function useSyncPaymentRecordToZoho() {
  const { tenantId } = useTenant();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ invoiceId, paymentRecordId }: { invoiceId: string; paymentRecordId: string }) => {
      const { data, error } = await supabase.functions.invoke("zoho-record-payment", {
        body: { tenantId, invoiceId, paymentRecordId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["payment-records", variables.invoiceId] });
    },
    onError: (err: Error) => {
      console.warn("Zoho payment record sync failed:", err.message);
    },
  });
}

export function useTestZohoConnection() {
  const { tenantId } = useTenant();

  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("zoho-test-connection", {
        body: { tenantId },
      });
      if (error) throw error;
      return data as { success: boolean; error?: string; organization_name?: string; expired?: boolean };
    },
  });
}

export function useBulkSyncToZoho() {
  const { tenantId } = useTenant();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("zoho-bulk-sync", {
        body: { tenantId },
      });
      if (error) throw error;
      return data as { total: number; synced: number; failed: number; errors: Array<{ invoice_number: string; error: string }> };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["zoho-status"] });
      if (data.failed === 0) {
        toast.success(`Successfully synced ${data.synced} invoice(s) to Zoho Books`);
      } else {
        toast.warning(`Synced ${data.synced} of ${data.total} invoices. ${data.failed} failed.`);
      }
    },
    onError: (err: Error) => {
      toast.error(`Bulk sync failed: ${err.message}`);
    },
  });
}

/**
 * Find paid invoices in SuaveCars that are not marked paid in Zoho Books
 * and push the missing customer payments. Useful when the rental sync succeeded
 * but the payment registration step failed (or was previously silenced).
 */
export function useSyncPaymentsToZoho() {
  const { tenantId } = useTenant();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("zoho-sync-payments", {
        body: { tenantId },
      });
      if (error) throw error;
      return data as { total: number; synced: number; failed: number; errors: Array<{ invoice_number: string; error: string }> };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["payment-records"] });
      if (data.total === 0) {
        toast.success("All paid invoices are already up to date in Zoho Books");
      } else if (data.failed === 0) {
        toast.success(`Recorded ${data.synced} missing payment(s) in Zoho Books`);
      } else {
        toast.warning(`Recorded ${data.synced} of ${data.total} payments. ${data.failed} failed.`);
      }
    },
    onError: (err: Error) => {
      toast.error(`Payment sync failed: ${err.message}`);
    },
  });
}

/**
 * Fire-and-forget Zoho sync for background auto-triggers.
 * Does not show toast or block UI — errors are silently logged.
 */
export function useZohoAutoSync() {
  const { tenantId, zohoConnected } = useTenant();

  const syncContact = async (clientId: string) => {
    if (!zohoConnected || !tenantId) return;
    try {
      await supabase.functions.invoke("zoho-sync-contact", {
        body: { tenantId, clientId },
      });
    } catch (err) {
      console.warn("Auto zoho-sync-contact failed:", err);
    }
  };

  const syncInvoice = async (invoiceId: string) => {
    if (!zohoConnected || !tenantId) return;
    try {
      await supabase.functions.invoke("zoho-sync-invoice", {
        body: { tenantId, invoiceId },
      });
    } catch (err) {
      console.warn("Auto zoho-sync-invoice failed:", err);
    }
  };

  const recordPayment = async (invoiceId: string) => {
    if (!zohoConnected || !tenantId) return;
    try {
      await supabase.functions.invoke("zoho-record-payment", {
        body: { tenantId, invoiceId },
      });
    } catch (err) {
      console.warn("Auto zoho-record-payment failed:", err);
    }
  };

  return { syncContact, syncInvoice, recordPayment, isConnected: !!zohoConnected };
}
