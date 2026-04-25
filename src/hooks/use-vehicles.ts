import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

export type VehicleStatus = "available" | "rented" | "maintenance" | "reserved" | "sold";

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
  tenant_id: string | null;
  created_at: string;
  updated_at: string;
  sold_amount: number | null;
  sold_at: string | null;
  status_start_date: string | null;
  status_end_date: string | null;
  status_notes: string | null;
  // Fleet asset / financial tracking
  purchase_price: number | null;
  purchase_date: string | null;
  residual_value: number | null;
  depreciation_years: number | null;
  planned_sell_date: string | null;
  sell_threshold_mileage: number | null;
  sell_threshold_maintenance_pct: number | null;
  sell_recommended: boolean;
  sell_recommended_at: string | null;
  sell_recommended_reasons: Array<{ type: string; message: string }> | null;
  car_models?: {
    brand: string;
    model: string;
    year?: number | null;
    category?: string | null;
    seats?: number | null;
    transmission?: string | null;
    fuel_type?: string | null;
    daily_rate: number;
    weekly_discount_percentage?: number | null;
    monthly_discount_percentage?: number | null;
    deposit_amount?: number | null;
    image_url?: string | null;
    features?: string[] | null;
  } | null;
}

export function useVehicles() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["vehicles", tenantId],
    queryFn: async () => {
      let query = supabase
        .from("vehicles")
        .select("*, car_models(*)")
        .order("created_at", { ascending: false });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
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
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["vehicles", "model", modelId, tenantId],
    queryFn: async () => {
      let query = supabase
        .from("vehicles")
        .select("*, car_models(*)")
        .eq("car_model_id", modelId)
        .order("license_plate");
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as Vehicle[];
    },
    enabled: !!modelId,
  });
}

export function useCreateVehicle() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  return useMutation({
    mutationFn: async (vehicle: Omit<Vehicle, "id" | "created_at" | "updated_at" | "car_models" | "tenant_id" | "sold_amount" | "sold_at" | "status_start_date" | "status_end_date" | "status_notes"> & { status_start_date?: string | null; status_end_date?: string | null; status_notes?: string | null }) => {
      const { data, error } = await supabase
        .from("vehicles")
        .insert({ ...vehicle, tenant_id: tenantId })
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
