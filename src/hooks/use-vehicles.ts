import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type VehicleStatus = "available" | "rented" | "maintenance" | "reserved";

export interface Vehicle {
  id: string;
  car_model_id: string;
  license_plate: string;
  color: string | null;
  vin: string | null;
  mileage: number | null;
  status: VehicleStatus;
  notes: string | null;
  insurance_expiry: string | null;
  registration_expiry: string | null;
  last_maintenance_km: number | null;
  created_at: string;
  updated_at: string;
  car_models?: any;
}

export function useVehicles() {
  return useQuery({
    queryKey: ["vehicles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicles")
        .select("*, car_models(*)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Vehicle[];
    },
  });
}

export function useVehicle(id: string) {
  return useQuery({
    queryKey: ["vehicles", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicles")
        .select("*, car_models(*)")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data as Vehicle;
    },
    enabled: !!id,
  });
}

export function useVehiclesByModel(modelId: string) {
  return useQuery({
    queryKey: ["vehicles", "model", modelId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicles")
        .select("*, car_models(*)")
        .eq("car_model_id", modelId)
        .order("license_plate");
      if (error) throw error;
      return data as Vehicle[];
    },
    enabled: !!modelId,
  });
}

export function useCreateVehicle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vehicle: Omit<Vehicle, "id" | "created_at" | "updated_at" | "car_models">) => {
      const { data, error } = await supabase
        .from("vehicles")
        .insert(vehicle)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vehicles"] });
    },
  });
}

export function useUpdateVehicle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Vehicle> & { id: string }) => {
      const { data, error } = await supabase
        .from("vehicles")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vehicles"] });
    },
  });
}

export function useDeleteVehicle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("vehicles").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vehicles"] });
    },
  });
}
