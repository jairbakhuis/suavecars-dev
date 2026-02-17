import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Vehicle } from "./use-vehicles";
import { DamageReport } from "./use-damage-reports";
import { useTenant } from "@/contexts/TenantContext";

export type MaintenanceType = "preventive" | "repair" | "damage_repair";

export interface VehicleMaintenance {
  id: string;
  vehicle_id: string;
  maintenance_type: MaintenanceType;
  description: string;
  cost: number;
  mileage_at_service: number;
  service_date: string;
  service_provider: string | null;
  documents: string[];
  damage_report_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  vehicles?: Vehicle;
  damage_reports?: DamageReport;
}

export interface MaintenanceStats {
  totalMaintenanceCost: number;
  totalRepairCost: number;
  totalDamageRepairCost: number;
  totalCost: number;
  maintenanceCount: number;
}

export function useVehicleMaintenance(vehicleId: string) {
  return useQuery({
    queryKey: ["vehicle-maintenance", vehicleId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicle_maintenance")
        .select(`
          *,
          vehicles(*, car_models(*)),
          damage_reports(*)
        `)
        .eq("vehicle_id", vehicleId)
        .order("service_date", { ascending: false });
      if (error) throw error;
      return data as VehicleMaintenance[];
    },
    enabled: !!vehicleId,
  });
}

export function useAllMaintenance() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["vehicle-maintenance", tenantId],
    queryFn: async () => {
      let query = supabase
        .from("vehicle_maintenance")
        .select(`*, vehicles(*, car_models(*)), damage_reports(*)`)
        .order("service_date", { ascending: false });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as VehicleMaintenance[];
    },
  });
}

export function useMaintenanceStats(vehicleId: string) {
  const { data: maintenance = [] } = useVehicleMaintenance(vehicleId);
  
  const stats: MaintenanceStats = {
    totalMaintenanceCost: maintenance
      .filter((m) => m.maintenance_type === "preventive")
      .reduce((sum, m) => sum + (m.cost || 0), 0),
    totalRepairCost: maintenance
      .filter((m) => m.maintenance_type === "repair")
      .reduce((sum, m) => sum + (m.cost || 0), 0),
    totalDamageRepairCost: maintenance
      .filter((m) => m.maintenance_type === "damage_repair")
      .reduce((sum, m) => sum + (m.cost || 0), 0),
    totalCost: maintenance.reduce((sum, m) => sum + (m.cost || 0), 0),
    maintenanceCount: maintenance.length,
  };
  
  return stats;
}

export function useCreateMaintenance() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  
  return useMutation({
    mutationFn: async (
      maintenance: Omit<VehicleMaintenance, "id" | "created_at" | "updated_at" | "vehicles" | "damage_reports">
    ) => {
      const { data, error } = await supabase
        .from("vehicle_maintenance")
        .insert({ ...maintenance, tenant_id: tenantId })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["vehicle-maintenance"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-maintenance", variables.vehicle_id] });
      queryClient.invalidateQueries({ queryKey: ["vehicles"] });
      queryClient.invalidateQueries({ queryKey: ["vehicles", variables.vehicle_id] });
    },
  });
}

export function useUpdateMaintenance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<VehicleMaintenance> & { id: string }) => {
      const { data, error } = await supabase
        .from("vehicle_maintenance")
        .update(updates)
        .eq("id", id)
        .select(`*, vehicles(*, car_models(*))`)
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["vehicle-maintenance"] });
      queryClient.invalidateQueries({ queryKey: ["vehicles"] });
      if (data?.vehicle_id) {
        queryClient.invalidateQueries({ queryKey: ["vehicles", data.vehicle_id] });
      }
    },
  });
}

export function useDeleteMaintenance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("vehicle_maintenance").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vehicle-maintenance"] });
      queryClient.invalidateQueries({ queryKey: ["vehicles"] });
    },
  });
}

// Helper function to check if vehicle needs maintenance
export function checkMaintenanceStatus(
  currentMileage: number,
  lastMaintenanceKm: number,
  intervalKm: number,
  reminderKm: number
): { needsMaintenance: boolean; isDueSoon: boolean; kmRemaining: number } {
  const kmSinceLastService = currentMileage - lastMaintenanceKm;
  const kmRemaining = intervalKm - kmSinceLastService;
  const isDueSoon = kmRemaining <= reminderKm && kmRemaining > 0;
  const needsMaintenance = kmRemaining <= 0;
  
  return {
    needsMaintenance,
    isDueSoon,
    kmRemaining,
  };
}
