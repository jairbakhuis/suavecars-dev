import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { CustomerException } from "@/lib/customer-exception-utils";

export function useCustomerExceptions(clientId: string | undefined) {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["customer-exceptions", clientId, tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customer_exceptions")
        .select("*")
        .eq("client_id", clientId!)
        .eq("tenant_id", tenantId!);
      if (error) throw error;
      return data as unknown as CustomerException[];
    },
    enabled: !!clientId && !!tenantId,
  });
}

export function useCustomerExceptionCounts() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["customer-exception-counts", tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customer_exceptions")
        .select("client_id")
        .eq("tenant_id", tenantId!)
        .eq("is_active", true);
      if (error) throw error;
      // Count per client
      const counts = new Map<string, number>();
      (data || []).forEach((row: { client_id: string }) => {
        counts.set(row.client_id, (counts.get(row.client_id) || 0) + 1);
      });
      return counts;
    },
    enabled: !!tenantId,
  });
}

export function useCreateCustomerException() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();

  return useMutation({
    mutationFn: async (
      exception: Omit<CustomerException, "id" | "created_at" | "updated_at" | "tenant_id">
    ) => {
      const { data, error } = await supabase
        .from("customer_exceptions")
        .insert({ ...exception, tenant_id: tenantId! } as any)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["customer-exceptions", variables.client_id] });
      queryClient.invalidateQueries({ queryKey: ["customer-exception-counts"] });
    },
  });
}

export function useUpdateCustomerException() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: Partial<CustomerException> & { id: string }) => {
      const { data, error } = await supabase
        .from("customer_exceptions")
        .update(updates as any)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customer-exceptions"] });
      queryClient.invalidateQueries({ queryKey: ["customer-exception-counts"] });
    },
  });
}

export function useDeleteCustomerException() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("customer_exceptions")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customer-exceptions"] });
      queryClient.invalidateQueries({ queryKey: ["customer-exception-counts"] });
    },
  });
}
