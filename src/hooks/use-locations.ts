import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

export interface PickupLocation {
  id: string;
  name: string;
  address: string;
  city: string | null;
  phone: string | null;
  email: string | null;
  operating_hours: string | null;
  is_active: boolean | null;
  latitude: number | null;
  longitude: number | null;
  pickup_fee: number | null;
  dropoff_fee: number | null;
  requires_customer_address: boolean | null;
  created_at: string;
  updated_at: string;
}

export function useLocations() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["locations", tenantId],
    queryFn: async () => {
      let query = supabase.from("pickup_locations").select("*").order("name", { ascending: true });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as PickupLocation[];
    },
  });
}

export function useLocation(id: string) {
  return useQuery({
    queryKey: ["locations", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pickup_locations")
        .select("*")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data as PickupLocation;
    },
    enabled: !!id,
  });
}

export function useCreateLocation() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  
  return useMutation({
    mutationFn: async (location: Omit<PickupLocation, "id" | "created_at" | "updated_at">) => {
      const { data, error } = await supabase
        .from("pickup_locations")
        .insert({ ...location, ...(tenantId ? { tenant_id: tenantId } : {}) })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["locations"] });
    },
  });
}

export function useUpdateLocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<PickupLocation> & { id: string }) => {
      const { data, error } = await supabase
        .from("pickup_locations")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["locations"] });
    },
  });
}

export function useDeleteLocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("pickup_locations").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["locations"] });
    },
  });
}
