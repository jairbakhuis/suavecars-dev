import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

export type DocumentEventType =
  | "contract"
  | "invoice"
  | "pickup"
  | "return"
  | "settlement"
  | "signed_contract"
  | "damage";

interface DocumentEvent {
  id: string;
  reservation_id: string;
  tenant_id: string;
  document_type: string;
  generated_at: string;
  sent_at: string | null;
  sent_to_email: string | null;
  created_at: string;
}

interface InsertDocumentEventParams {
  reservationId: string;
  tenantId: string;
  documentType: DocumentEventType;
  sentAt?: string | null;
  sentToEmail?: string | null;
}

export function useDocumentEvents(reservationId: string) {
  return useQuery({
    queryKey: ["document-events", reservationId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("document_events")
        .select("*")
        .eq("reservation_id", reservationId)
        .order("generated_at", { ascending: false });

      if (error) throw error;

      // Group by document_type, return only the latest per type
      const latestByType = new Map<string, DocumentEvent>();
      for (const event of (data as DocumentEvent[]) || []) {
        if (!latestByType.has(event.document_type)) {
          latestByType.set(event.document_type, event);
        }
      }
      return Array.from(latestByType.values());
    },
    enabled: !!reservationId,
  });
}

export function useInsertDocumentEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: InsertDocumentEventParams) => {
      // 60-second dedup guard
      const sixtySecondsAgo = new Date(Date.now() - 60_000).toISOString();
      const { data: existing } = await supabase
        .from("document_events")
        .select("id")
        .eq("reservation_id", params.reservationId)
        .eq("document_type", params.documentType)
        .gte("generated_at", sixtySecondsAgo)
        .limit(1);

      if (existing && existing.length > 0) {
        return null; // Skip duplicate
      }

      const { error } = await supabase.from("document_events").insert({
        reservation_id: params.reservationId,
        tenant_id: params.tenantId,
        document_type: params.documentType,
        sent_at: params.sentAt || null,
        sent_to_email: params.sentToEmail || null,
      });

      if (error) throw error;
    },
    onSuccess: (_data, params) => {
      queryClient.invalidateQueries({
        queryKey: ["document-events", params.reservationId],
      });
    },
  });
}
