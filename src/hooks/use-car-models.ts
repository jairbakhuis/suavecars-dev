import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface CarModel {
  id: string;
  brand: string;
  model: string;
  year: number | null;
  category: string | null;
  seats: number | null;
  transmission: string | null;
  fuel_type: string | null;
  daily_rate: number;
  weekly_rate: number | null;
  monthly_rate: number | null;
  deposit_amount: number | null;
  image_url: string | null;
  features: string[] | null;
  created_at: string;
  updated_at: string;
}

export function useCarModels() {
  return useQuery({
    queryKey: ["car-models"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("car_models")
        .select("*")
        .order("brand", { ascending: true });
      if (error) throw error;
      return data as CarModel[];
    },
  });
}

export function useCarModel(id: string) {
  return useQuery({
    queryKey: ["car-models", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("car_models")
        .select("*")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data as CarModel;
    },
    enabled: !!id,
  });
}

export function useCreateCarModel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (model: Omit<CarModel, "id" | "created_at" | "updated_at">) => {
      const { data, error } = await supabase
        .from("car_models")
        .insert(model)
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
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<CarModel> & { id: string }) => {
      const { data, error } = await supabase
        .from("car_models")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["car-models"] });
      queryClient.invalidateQueries({ queryKey: ["public-vehicles"] });
      queryClient.invalidateQueries({ queryKey: ["public-car-models"] });
      queryClient.invalidateQueries({ queryKey: ["public-vehicle"] });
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
