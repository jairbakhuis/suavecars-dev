import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

export interface CarModel {
  id: string;
  brand: string;
  model: string;
  year: number | null;
  category: string | null;
  seats: number | null;
  luggage_capacity: number | null;
  transmission: string | null;
  fuel_type: string | null;
  daily_rate: number;
  weekly_discount_percentage: number | null;
  monthly_discount_percentage: number | null;
  deposit_amount: number | null;
  image_url: string | null;
  features: string[] | null;
  tenant_id: string | null;
  is_placeholder?: boolean;
  created_at: string;
  updated_at: string;
}

export function useCarModels(options: { includePlaceholder?: boolean } = {}) {
  const { tenantId } = useTenant();
  const { includePlaceholder = false } = options;
  return useQuery({
    queryKey: ["car-models", tenantId, includePlaceholder],
    queryFn: async () => {
      let query = supabase
        .from("car_models")
        .select("*")
        .order("brand", { ascending: true });
      if (!includePlaceholder) query = query.eq("is_placeholder", false);
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as CarModel[];
    },
  });
}

export function useCarModel(id: string) {
  return useQuery({
    queryKey: ["car-models", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("car_models").select("*").eq("id", id).single();
      if (error) throw error;
      return data as CarModel;
    },
    enabled: !!id,
  });
}

export function useCreateCarModel() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  return useMutation({
    mutationFn: async (model: Omit<CarModel, "id" | "created_at" | "updated_at" | "tenant_id">) => {
      const { data, error } = await supabase
        .from("car_models")
        .insert({ ...model, tenant_id: tenantId })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["car-models"] });
    },
  });
}

export function useUpdateCarModel() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<CarModel> & { id: string }) => {
      const { data, error } = await supabase.from("car_models").update(updates).eq("id", id).select().single();
      if (error) throw error;

      const touchedDiscountFields =
        Object.prototype.hasOwnProperty.call(updates, "weekly_discount_percentage") ||
        Object.prototype.hasOwnProperty.call(updates, "monthly_discount_percentage");

      if (tenantId && touchedDiscountFields) {
        const { error: tenantError } = await supabase
          .from("tenants")
          .update({ vehicle_discount_migration_acknowledged: true } as any)
          .eq("id", tenantId);

        if (tenantError) throw tenantError;
      }

      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["car-models"] });
      queryClient.invalidateQueries({ queryKey: ["public-vehicles"] });
      queryClient.invalidateQueries({ queryKey: ["public-car-models"] });
      queryClient.invalidateQueries({ queryKey: ["public-vehicle"] });
      queryClient.invalidateQueries({ queryKey: ["tenant"] });
    },
  });
}

export function useDeleteCarModel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("car_models").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["car-models"] });
    },
  });
}
