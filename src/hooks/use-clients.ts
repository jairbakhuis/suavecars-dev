import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { useZohoAutoSync } from "@/hooks/use-zoho-sync";

export interface Client {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string;
  address: string | null;
  city: string | null;
  country: string | null;
  id_type: string | null;
  id_number: string | null;
  driver_license_number: string | null;
  driver_license_expiry: string | null;
  driver_license_image_url: string | null;
  date_of_birth: string | null;
  notes: string | null;
  communication_preference: string;
  tenant_id: string | null;
  zoho_contact_id: string | null;
  created_at: string;
  updated_at: string;
}

export function useClients() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["clients", tenantId],
    queryFn: async () => {
      let query = supabase.from("clients").select("*").order("last_name", { ascending: true });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as Client[];
    },
  });
}

export function useClient(id: string) {
  return useQuery({
    queryKey: ["clients", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("clients").select("*").eq("id", id).single();
      if (error) throw error;
      return data as Client;
    },
    enabled: !!id,
  });
}

export function useCreateClient() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  const { syncContact, isConnected } = useZohoAutoSync();

  return useMutation({
    mutationFn: async (client: Omit<Client, "id" | "created_at" | "updated_at" | "tenant_id" | "zoho_contact_id">) => {
      const { data, error } = await supabase
        .from("clients")
        .insert({ ...client, tenant_id: tenantId })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      // Auto-sync new client to Zoho (fire-and-forget)
      if (isConnected && data?.id) {
        syncContact(data.id);
      }
    },
  });
}

export function useUpdateClient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Client> & { id: string }) => {
      const { data, error } = await supabase.from("clients").update(updates).eq("id", id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
    },
  });
}

export function useDeleteClient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("clients").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
    },
  });
}
