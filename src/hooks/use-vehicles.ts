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
  is_placeholder: boolean;
  hidden_from_website: boolean;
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
  sell_recommended_reasons: unknown;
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
    is_placeholder?: boolean;
  } | null;
}

interface VehiclesOptions {
  /** Include the tenant's placeholder/dummy vehicle in the result. Defaults to false. */
  includePlaceholder?: boolean;
}

export function useVehicles(options: VehiclesOptions = {}) {
  const { includePlaceholder = false } = options;
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["vehicles", tenantId, includePlaceholder],
    queryFn: async () => {
      let query = supabase
        .from("vehicles")
        .select("*, car_models(*)")
        .order("created_at", { ascending: false });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      if (!includePlaceholder) query = query.eq("is_placeholder", false);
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
        .eq("is_placeholder", false)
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
    mutationFn: async (vehicle: Partial<Omit<Vehicle, "id" | "created_at" | "updated_at" | "car_models" | "tenant_id">> & { car_model_id: string; license_plate: string; status: VehicleStatus }) => {
      const { data, error } = await supabase
        .from("vehicles")
        .insert({ ...vehicle, tenant_id: tenantId } as any)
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
        .update(updates as any)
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
      // Safety: never allow deleting the placeholder vehicle
      const { data: vehicle } = await supabase
        .from("vehicles")
        .select("is_placeholder")
        .eq("id", id)
        .single();
      if ((vehicle as any)?.is_placeholder) {
        throw new Error("The placeholder vehicle cannot be deleted.");
      }
      const { error } = await supabase.from("vehicles").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vehicles"] });
    },
  });
}

/** Helper to check if a vehicle is the tenant's internal placeholder. */
export function isPlaceholderVehicle(v: { is_placeholder?: boolean | null } | null | undefined): boolean {
  return !!v?.is_placeholder;
}
