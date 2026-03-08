import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

export interface SelfPickupAddress {
  label: string;
  address: string;
}

export interface PickupLocation {
  id: string;
  name: string;
  address: string;
  city: string | null;
  phone: string | null;
  email: string | null;
  operating_hours: string | null;
  opening_time: string | null;
  closing_time: string | null;
  is_active: boolean | null;
  latitude: number | null;
  longitude: number | null;
  pickup_fee: number | null;
  dropoff_fee: number | null;
  requires_customer_address: boolean | null;
  is_self_pickup: boolean;
  self_pickup_addresses: SelfPickupAddress[];
  created_at: string;
  updated_at: string;
}

/**
 * Filter locations that are open at the given time (HH:MM format).
 * If a location has no opening/closing time set, it's considered always open.
 */
export function filterLocationsByTime(locations: PickupLocation[], time: string | undefined): PickupLocation[] {
  if (!time) return locations;
  const minutes = timeToMinutes(time);
  if (minutes === null) return locations;
  return locations.filter((loc) => {
    const open = timeToMinutes(loc.opening_time || "");
    const close = timeToMinutes(loc.closing_time || "");
    if (open === null || close === null) return true; // no hours set = always open
    return minutes >= open && minutes <= close;
  });
}

function timeToMinutes(time: string): number | null {
  const match = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  return parseInt(match[1]) * 60 + parseInt(match[2]);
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
      return (data || []).map((d) => ({
        ...d,
        self_pickup_addresses: (Array.isArray(d.self_pickup_addresses) ? d.self_pickup_addresses : []) as unknown as SelfPickupAddress[],
      })) as unknown as PickupLocation[];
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
      return {
        ...data,
        self_pickup_addresses: (Array.isArray(data.self_pickup_addresses) ? data.self_pickup_addresses : []),
      } as unknown as PickupLocation;
    },
    enabled: !!id,
  });
}

export function useCreateLocation() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  
  return useMutation({
    mutationFn: async (location: Omit<PickupLocation, "id" | "created_at" | "updated_at">) => {
      const { self_pickup_addresses, ...rest } = location;
      const { data, error } = await supabase
        .from("pickup_locations")
        .insert({ ...rest, self_pickup_addresses: JSON.parse(JSON.stringify(self_pickup_addresses || [])), ...(tenantId ? { tenant_id: tenantId } : {}) })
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
      const { self_pickup_addresses, ...rest } = updates;
      const payload: Record<string, unknown> = { ...rest };
      if (self_pickup_addresses !== undefined) payload.self_pickup_addresses = JSON.parse(JSON.stringify(self_pickup_addresses));
      const { data, error } = await supabase
        .from("pickup_locations")
        .update(payload)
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
