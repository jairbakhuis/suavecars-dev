import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Vehicle } from "./use-vehicles";
import { useTenant } from "@/contexts/TenantContext";

export interface VehiclePeriodicInspection {
  id: string;
  vehicle_id: string;
  tenant_id: string | null;
  inspection_date: string;
  expiry_date: string;
  inspector_name: string | null;
  inspection_station: string | null;
  result: string;
  cost: number;
  document_url: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  vehicles?: Vehicle;
}

export function useVehiclePeriodicInspections(vehicleId: string) {
  return useQuery({
    queryKey: ["vehicle-periodic-inspections", vehicleId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicle_periodic_inspections")
        .select("*")
        .eq("vehicle_id", vehicleId)
        .order("expiry_date", { ascending: false });
      if (error) throw error;
      return data as VehiclePeriodicInspection[];
    },
    enabled: !!vehicleId,
  });
}

export function useAllVehiclePeriodicInspections() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["vehicle-periodic-inspections", "all", tenantId],
    queryFn: async () => {
      let query = supabase
        .from("vehicle_periodic_inspections")
        .select(`*, vehicles(*, car_models(*))`)
        .order("expiry_date", { ascending: false });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as VehiclePeriodicInspection[];
    },
  });
}

export function useCreateVehiclePeriodicInspection() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();

  return useMutation({
    mutationFn: async (
      inspection: Omit<VehiclePeriodicInspection, "id" | "created_at" | "updated_at" | "vehicles" | "tenant_id">
    ) => {
      const { data, error } = await supabase
        .from("vehicle_periodic_inspections")
        .insert({ ...inspection, tenant_id: tenantId })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["vehicle-periodic-inspections"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-periodic-inspections", variables.vehicle_id] });
    },
  });
}

export function useUpdateVehiclePeriodicInspection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<VehiclePeriodicInspection> & { id: string }) => {
      const { data, error } = await supabase
        .from("vehicle_periodic_inspections")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["vehicle-periodic-inspections"] });
      if (data?.vehicle_id) {
        queryClient.invalidateQueries({ queryKey: ["vehicle-periodic-inspections", data.vehicle_id] });
      }
    },
  });
}

export function useDeleteVehiclePeriodicInspection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("vehicle_periodic_inspections").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vehicle-periodic-inspections"] });
    },
  });
}

export function getInspectionExpiryStatus(inspection: VehiclePeriodicInspection | undefined) {
  if (!inspection) {
    return { isExpired: false, expiringSoon: false, daysUntilExpiry: null };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(inspection.expiry_date);
  expiry.setHours(0, 0, 0, 0);
  const diffMs = expiry.getTime() - today.getTime();
  const daysUntilExpiry = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  const isExpired = daysUntilExpiry < 0;
  const expiringSoon = !isExpired && daysUntilExpiry <= 30;
  return { isExpired, expiringSoon, daysUntilExpiry };
}

export async function uploadPeriodicInspectionDocument(file: File, vehicleId: string): Promise<string> {
  const fileExt = file.name.split(".").pop();
  const fileName = `${vehicleId}/${Date.now()}.${fileExt}`;

  const { error: uploadError } = await supabase.storage
    .from("periodic-inspection-documents")
    .upload(fileName, file);

  if (uploadError) throw uploadError;

  const { data } = supabase.storage
    .from("periodic-inspection-documents")
    .getPublicUrl(fileName);

  return data.publicUrl;
}
