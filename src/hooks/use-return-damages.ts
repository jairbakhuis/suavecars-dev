import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DamageReport } from "./use-damage-reports";

export function useReturnDamagesForReservation(reservationId: string) {
  return useQuery({
    queryKey: ["return-damages", reservationId],
    queryFn: async () => {
      // First get the return inspection for this reservation
      const { data: inspection, error: inspectionError } = await supabase
        .from("vehicle_inspections")
        .select("inspected_at")
        .eq("reservation_id", reservationId)
        .eq("inspection_type", "return")
        .maybeSingle();

      if (inspectionError) throw inspectionError;
      if (!inspection) return [];

      // Get damages reported around the return time (within 5 minutes)
      const returnTime = new Date(inspection.inspected_at).getTime();
      const fiveMinutes = 5 * 60 * 1000;
      const startTime = new Date(returnTime - fiveMinutes).toISOString();
      const endTime = new Date(returnTime + fiveMinutes).toISOString();

      const { data: damages, error: damagesError } = await supabase
        .from("damage_reports")
        .select("*")
        .eq("reservation_id", reservationId)
        .gte("reported_at", startTime)
        .lte("reported_at", endTime);

      if (damagesError) throw damagesError;
      return (damages as DamageReport[]) || [];
    },
    enabled: !!reservationId,
  });
}

// Hook to check if a reservation has return damages (for quick detection)
export function useReservationHasReturnDamages(reservationId: string) {
  const { data: damages = [], isLoading } = useReturnDamagesForReservation(reservationId);
  
  return {
    hasDamages: damages.length > 0,
    damageCount: damages.length,
    estimatedTotal: damages.reduce((sum, d) => sum + (d.repair_cost || 0), 0),
    damages,
    isLoading,
  };
}
