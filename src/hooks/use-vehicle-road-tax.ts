import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Vehicle } from "./use-vehicles";
import { useTenant } from "@/contexts/TenantContext";

export interface VehicleRoadTax {
  id: string;
  vehicle_id: string;
  amount: number;
  period_type: "half_year" | "full_year";
  payment_date: string;
  period_start: string;
  period_end: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  vehicles?: Vehicle;
}

export function useVehicleRoadTax(vehicleId: string) {
  return useQuery({
    queryKey: ["vehicle-road-tax", vehicleId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicle_road_tax")
        .select("*")
        .eq("vehicle_id", vehicleId)
        .order("period_end", { ascending: false });
      if (error) throw error;
      return data as VehicleRoadTax[];
    },
    enabled: !!vehicleId,
  });
}

export function useAllVehicleRoadTax() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["vehicle-road-tax", tenantId],
    queryFn: async () => {
      let query = supabase
        .from("vehicle_road_tax")
        .select(`*, vehicles(*, car_models(*))`)
        .order("period_end", { ascending: false });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as VehicleRoadTax[];
    },
  });
}

export function useCreateVehicleRoadTax() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  
  return useMutation({
    mutationFn: async (
      roadTax: Omit<VehicleRoadTax, "id" | "created_at" | "updated_at" | "vehicles">
    ) => {
      const { data, error } = await supabase
        .from("vehicle_road_tax")
        .insert({ ...roadTax, tenant_id: tenantId })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["vehicle-road-tax"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-road-tax", variables.vehicle_id] });
    },
  });
}

export function useUpdateVehicleRoadTax() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<VehicleRoadTax> & { id: string }) => {
      const { data, error } = await supabase
        .from("vehicle_road_tax")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["vehicle-road-tax"] });
      if (data?.vehicle_id) {
        queryClient.invalidateQueries({ queryKey: ["vehicle-road-tax", data.vehicle_id] });
      }
    },
  });
}

export function useDeleteVehicleRoadTax() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("vehicle_road_tax").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vehicle-road-tax"] });
    },
  });
}

// Helper function to calculate the next road tax period
// Road tax can only start at Jan 1 or Jul 1
export function calculateNextRoadTaxPeriod(
  currentPeriodEnd: Date,
  periodType: "half_year" | "full_year"
): { periodStart: Date; periodEnd: Date } {
  const endDate = new Date(currentPeriodEnd);
  
  // Next period starts the day after the current period ends
  const nextStart = new Date(endDate);
  nextStart.setDate(nextStart.getDate() + 1);
  
  // Snap to Jan 1 or Jul 1
  let periodStart: Date;
  if (nextStart.getMonth() < 6) {
    // Snap to Jan 1 of same year
    periodStart = new Date(nextStart.getFullYear(), 0, 1);
  } else {
    // Snap to Jul 1 of same year
    periodStart = new Date(nextStart.getFullYear(), 6, 1);
  }
  
  // Calculate period end based on type
  let periodEnd: Date;
  if (periodType === "half_year") {
    periodEnd = new Date(periodStart);
    periodEnd.setMonth(periodEnd.getMonth() + 6);
    periodEnd.setDate(periodEnd.getDate() - 1);
  } else {
    periodEnd = new Date(periodStart);
    periodEnd.setFullYear(periodEnd.getFullYear() + 1);
    periodEnd.setDate(periodEnd.getDate() - 1);
  }
  
  return { periodStart, periodEnd };
}

// Get the latest road tax for a vehicle and check if renewal is needed
export function getRoadTaxRenewalStatus(
  roadTax: VehicleRoadTax | undefined
): {
  needsRenewal: boolean;
  renewalDueSoon: boolean;
  daysUntilRenewal: number;
  nextPeriodStart: Date | null;
} {
  if (!roadTax) {
    return {
      needsRenewal: false,
      renewalDueSoon: false,
      daysUntilRenewal: 0,
      nextPeriodStart: null,
    };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const periodEnd = new Date(roadTax.period_end);
  periodEnd.setHours(0, 0, 0, 0);

  const daysUntilRenewal = Math.ceil((periodEnd.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  const needsRenewal = daysUntilRenewal < 0;
  const renewalDueSoon = daysUntilRenewal >= 0 && daysUntilRenewal <= 30;

  const { periodStart: nextPeriodStart } = calculateNextRoadTaxPeriod(
    periodEnd,
    roadTax.period_type
  );

  return {
    needsRenewal,
    renewalDueSoon,
    daysUntilRenewal,
    nextPeriodStart,
  };
}
