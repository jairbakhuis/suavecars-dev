import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

export interface Organisation {
  id: string;
  tenant_id: string;
  name: string;
  industry: string | null;
  email: string;
  phone: string | null;
  address: string | null;
  tax_id: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface OrganisationClient {
  id: string;
  organisation_id: string;
  client_id: string;
  tenant_id: string;
  role: string | null;
  created_at: string;
}

export function useOrganisations() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["organisations", tenantId],
    queryFn: async () => {
      let query = supabase.from("organisations").select("*").order("name");
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as unknown as Organisation[];
    },
    enabled: !!tenantId,
  });
}

export function useCreateOrganisation() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  return useMutation({
    mutationFn: async (org: Omit<Organisation, "id" | "tenant_id" | "created_at" | "updated_at" | "is_active">) => {
      const { data, error } = await supabase
        .from("organisations")
        .insert({ ...org, tenant_id: tenantId, is_active: true } as any)
        .select()
        .single();
      if (error) throw error;
      return data as unknown as Organisation;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organisations"] });
    },
  });
}

export function useUpdateOrganisation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Organisation> & { id: string }) => {
      const { data, error } = await supabase
        .from("organisations")
        .update(updates as any)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data as unknown as Organisation;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organisations"] });
    },
  });
}

export function useDeleteOrganisation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("organisations").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organisations"] });
      queryClient.invalidateQueries({ queryKey: ["organisation-clients"] });
    },
  });
}

// Organisation-Client link table
export function useOrganisationClients(organisationId?: string) {
  return useQuery({
    queryKey: ["organisation-clients", organisationId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("organisation_clients")
        .select("*")
        .eq("organisation_id", organisationId!);
      if (error) throw error;
      return data as unknown as OrganisationClient[];
    },
    enabled: !!organisationId,
  });
}

export function useClientOrganisations(clientId?: string) {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["client-organisations", clientId, tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("organisation_clients")
        .select("*, organisations(*)")
        .eq("client_id", clientId!)
        .eq("tenant_id", tenantId!);
      if (error) throw error;
      return (data || []).map((row: any) => ({
        ...row,
        organisation: row.organisations as Organisation,
      }));
    },
    enabled: !!clientId && !!tenantId,
  });
}

export function useLinkClientToOrg() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  return useMutation({
    mutationFn: async ({ organisationId, clientId }: { organisationId: string; clientId: string }) => {
      const { data, error } = await supabase
        .from("organisation_clients")
        .insert({ organisation_id: organisationId, client_id: clientId, tenant_id: tenantId } as any)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organisation-clients"] });
      queryClient.invalidateQueries({ queryKey: ["client-organisations"] });
    },
  });
}

export function useUnlinkClientFromOrg() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ organisationId, clientId }: { organisationId: string; clientId: string }) => {
      const { error } = await supabase
        .from("organisation_clients")
        .delete()
        .eq("organisation_id", organisationId)
        .eq("client_id", clientId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organisation-clients"] });
      queryClient.invalidateQueries({ queryKey: ["client-organisations"] });
    },
  });
}

// Count linked clients per organisation
export function useOrganisationClientCounts() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["organisation-client-counts", tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("organisation_clients")
        .select("organisation_id")
        .eq("tenant_id", tenantId!);
      if (error) throw error;
      const counts = new Map<string, number>();
      (data || []).forEach((row: any) => {
        counts.set(row.organisation_id, (counts.get(row.organisation_id) || 0) + 1);
      });
      return counts;
    },
    enabled: !!tenantId,
  });
}
