import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Vehicle } from "./use-vehicles";
import { useTenant } from "@/contexts/TenantContext";

export interface VehicleInsurance {
  id: string;
  vehicle_id: string;
  policy_number: string;
  provider: string;
  coverage_type: string | null;
  premium_amount: number;
  start_date: string;
  end_date: string;
  document_url: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  vehicles?: Vehicle;
}

export function useVehicleInsurance(vehicleId: string) {
  return useQuery({
    queryKey: ["vehicle-insurance", vehicleId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicle_insurance")
        .select("*")
        .eq("vehicle_id", vehicleId)
        .order("end_date", { ascending: false });
      if (error) throw error;
      return data as VehicleInsurance[];
    },
    enabled: !!vehicleId,
  });
}

export function useAllVehicleInsurance() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["vehicle-insurance", tenantId],
    queryFn: async () => {
      let query = supabase
        .from("vehicle_insurance")
        .select(`*, vehicles(*, car_models(*))`)
        .order("end_date", { ascending: false });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as VehicleInsurance[];
    },
  });
}

export function useCreateVehicleInsurance() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  
  return useMutation({
    mutationFn: async (
      insurance: Omit<VehicleInsurance, "id" | "created_at" | "updated_at" | "vehicles">
    ) => {
      const { data, error } = await supabase
        .from("vehicle_insurance")
        .insert({ ...insurance, tenant_id: tenantId })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["vehicle-insurance"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-insurance", variables.vehicle_id] });
    },
  });
}

export function useUpdateVehicleInsurance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<VehicleInsurance> & { id: string }) => {
      const { data, error } = await supabase
        .from("vehicle_insurance")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["vehicle-insurance"] });
      if (data?.vehicle_id) {
        queryClient.invalidateQueries({ queryKey: ["vehicle-insurance", data.vehicle_id] });
      }
    },
  });
}

export function useDeleteVehicleInsurance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("vehicle_insurance").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vehicle-insurance"] });
    },
  });
}

// Helper to upload insurance document
export async function uploadInsuranceDocument(file: File, vehicleId: string): Promise<string> {
  const fileExt = file.name.split(".").pop();
  const fileName = `${vehicleId}/${Date.now()}.${fileExt}`;

  const { error: uploadError } = await supabase.storage
    .from("insurance-documents")
    .upload(fileName, file);

  if (uploadError) throw uploadError;

  const { data } = supabase.storage
    .from("insurance-documents")
    .getPublicUrl(fileName);

  return data.publicUrl;
}
