import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

export type FuelLevel = "empty" | "two_eighths" | "quarter" | "three_eighths" | "half" | "four_eighths" | "five_eighths" | "three_quarters" | "six_eighths" | "seven_eighths" | "full";
export type InspectionType = "check_out" | "check_in" | "pickup" | "return";

export interface VehicleInspection {
  id: string;
  reservation_id: string;
  vehicle_id: string;
  inspection_type: InspectionType;
  mileage: number;
  fuel_level: FuelLevel;
  exterior_condition: string | null;
  interior_condition: string | null;
  photos: string[];
  notes: string | null;
  inspected_by: string | null;
  inspected_at: string;
  signature_url: string | null;
  signed_at: string | null;
  created_at: string;
  updated_at: string;
}

export function useVehicleInspections(reservationId?: string) {
  return useQuery({
    queryKey: ["vehicle-inspections", reservationId],
    queryFn: async () => {
      let query = supabase
        .from("vehicle_inspections")
        .select("*")
        .order("inspected_at", { ascending: false });
      
      if (reservationId) {
        query = query.eq("reservation_id", reservationId);
      }
      
      const { data, error } = await query;
      if (error) throw error;
      return data as VehicleInspection[];
    },
    enabled: reservationId !== "",
  });
}

export function useReservationInspections(reservationId: string) {
  return useQuery({
    queryKey: ["vehicle-inspections", "reservation", reservationId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicle_inspections")
        .select("*")
        .eq("reservation_id", reservationId)
        .order("inspected_at", { ascending: true });
      if (error) throw error;
      return data as VehicleInspection[];
    },
    enabled: !!reservationId,
  });
}

export function useCreateVehicleInspection() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (
      inspection: Omit<VehicleInspection, "id" | "created_at" | "updated_at">
    ) => {
      // Create the inspection
      const { data, error } = await supabase
        .from("vehicle_inspections")
        .insert(inspection)
        .select()
        .single();
      if (error) throw error;

      // Update vehicle mileage to match the inspection mileage
      const { error: vehicleError } = await supabase
        .from("vehicles")
        .update({ mileage: inspection.mileage })
        .eq("id", inspection.vehicle_id);
      
      if (vehicleError) {
        console.error("Failed to update vehicle mileage:", vehicleError);
      }

      // Sync contract mileage/fuel from inspection
      if (inspection.reservation_id) {
        const isPickup = inspection.inspection_type === "check_out" || inspection.inspection_type === "pickup";
        const contractUpdate = isPickup
          ? { start_mileage: inspection.mileage, fuel_level_start: inspection.fuel_level }
          : { end_mileage: inspection.mileage, fuel_level_end: inspection.fuel_level };

        const { error: contractError } = await supabase
          .from("contracts")
          .update(contractUpdate)
          .eq("reservation_id", inspection.reservation_id);

        if (contractError) {
          console.error("Failed to sync contract from inspection:", contractError);
        }
      }

      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vehicle-inspections"] });
      queryClient.invalidateQueries({ queryKey: ["vehicles"] });
      queryClient.invalidateQueries({ queryKey: ["contracts"] });
    },
  });
}

export function useUpdateVehicleInspection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: Partial<VehicleInspection> & { id: string }) => {
      const { data, error } = await supabase
        .from("vehicle_inspections")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vehicle-inspections"] });
    },
  });
}

// Helper to upload inspection photo
export async function uploadInspectionPhoto(
  file: File,
  reservationId: string
): Promise<string> {
  const fileExt = file.name.split(".").pop();
  const fileName = `${reservationId}/${Date.now()}.${fileExt}`;
  
  const { error } = await supabase.storage
    .from("inspection-photos")
    .upload(fileName, file);
  
  if (error) throw error;
  
  const { data } = supabase.storage
    .from("inspection-photos")
    .getPublicUrl(fileName);
  
  return data.publicUrl;
}
