import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

export interface ClientAttachment {
  id: string;
  client_id: string;
  tenant_id: string;
  file_name: string;
  file_path: string;
  file_type: string | null;
  file_size: number | null;
  category: string;
  notes: string | null;
  uploaded_by: string | null;
  created_at: string;
}

export function useClientAttachments(clientId: string | undefined) {
  const { tenantId } = useTenant();

  return useQuery({
    queryKey: ["client-attachments", clientId, tenantId],
    queryFn: async () => {
      if (!clientId || !tenantId) return [];
      const { data, error } = await supabase
        .from("client_attachments")
        .select("*")
        .eq("client_id", clientId)
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as ClientAttachment[];
    },
    enabled: !!clientId && !!tenantId,
  });
}

export function useCreateClientAttachment() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();

  return useMutation({
    mutationFn: async (attachment: {
      client_id: string;
      file_name: string;
      file_path: string;
      file_type?: string;
      file_size?: number;
      category: string;
      notes?: string;
    }) => {
      const { data: userData } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from("client_attachments")
        .insert({
          ...attachment,
          tenant_id: tenantId!,
          uploaded_by: userData.user?.id || null,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["client-attachments", data.client_id] });
    },
  });
}

export function useDeleteClientAttachment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, filePath, clientId }: { id: string; filePath: string; clientId: string }) => {
      // Delete from storage
      await supabase.storage.from("client-attachments").remove([filePath]);
      // Delete record
      const { error } = await supabase.from("client_attachments").delete().eq("id", id);
      if (error) throw error;
      return clientId;
    },
    onSuccess: (clientId) => {
      queryClient.invalidateQueries({ queryKey: ["client-attachments", clientId] });
    },
  });
}
