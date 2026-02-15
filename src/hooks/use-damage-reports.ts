import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { Vehicle } from "./use-vehicles";
import { Reservation } from "./use-reservations";

export type DamageSeverity = "minor" | "moderate" | "severe";

export interface DamageReport {
  id: string;
  vehicle_id: string;
  reservation_id: string | null;
  reported_at: string;
  damage_type: string;
  severity: DamageSeverity;
  location_on_vehicle: string | null;
  description: string;
  repair_cost: number | null;
  repaired_at: string | null;
  images: string[] | null;
  notes: string | null;
  marker_x: number | null;
  marker_y: number | null;
  created_at: string;
  updated_at: string;
  vehicles?: Vehicle;
  reservations?: Reservation;
}

export function useDamageReports() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["damage-reports", tenantId],
    queryFn: async () => {
      let query = supabase
        .from("damage_reports")
        .select(`
          *,
          vehicles(*, car_models(*)),
          reservations(*, clients(*))
        `)
        .order("reported_at", { ascending: false });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as DamageReport[];
    },
  });
}

export function useDamageReport(id: string) {
  return useQuery({
    queryKey: ["damage-reports", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("damage_reports")
        .select(`
          *,
          vehicles(*, car_models(*)),
          reservations(*, clients(*))
        `)
        .eq("id", id)
        .single();
      if (error) throw error;
      return data as DamageReport;
    },
    enabled: !!id,
  });
}

export function useVehicleDamageReports(vehicleId: string) {
  return useQuery({
    queryKey: ["damage-reports", "vehicle", vehicleId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("damage_reports")
        .select("*")
        .eq("vehicle_id", vehicleId)
        .order("reported_at", { ascending: false });
      if (error) throw error;
      return data as DamageReport[];
    },
    enabled: !!vehicleId,
  });
}

export function useCreateDamageReport() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  
  return useMutation({
    mutationFn: async (report: Omit<DamageReport, "id" | "created_at" | "updated_at" | "vehicles" | "reservations">) => {
      const { data, error } = await supabase
        .from("damage_reports")
        .insert({ ...report, tenant_id: tenantId })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["damage-reports"] });
    },
  });
}

export function useUpdateDamageReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<DamageReport> & { id: string }) => {
      const { data, error } = await supabase
        .from("damage_reports")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["damage-reports"] });
    },
  });
}

export function useDeleteDamageReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("damage_reports").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["damage-reports"] });
    },
  });
}
