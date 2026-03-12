import { useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { Reservation } from "./use-reservations";
import { differenceInHours, parseISO, format } from "date-fns";

export type RiskLevel = "low" | "medium" | "high";

export interface RiskScore {
  level: RiskLevel;
  reasons: string[];
  dismissed: boolean;
}

interface RiskDismissal {
  id: string;
  reservation_id: string;
  tenant_id: string;
  dismissed_by: string;
  dismissed_at: string;
  risk_level: string;
  reasons: string[];
}

export function useRiskDismissals() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["risk-dismissals", tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("risk_flag_dismissals")
        .select("*")
        .eq("tenant_id", tenantId!);
      if (error) throw error;
      return data as RiskDismissal[];
    },
    enabled: !!tenantId,
  });
}

export function useDismissRiskFlag() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();

  return useMutation({
    mutationFn: async ({
      reservationId,
      riskLevel,
      reasons,
      userId,
    }: {
      reservationId: string;
      riskLevel: string;
      reasons: string[];
      userId: string;
    }) => {
      const { error } = await supabase
        .from("risk_flag_dismissals")
        .insert({
          reservation_id: reservationId,
          tenant_id: tenantId!,
          dismissed_by: userId,
          risk_level: riskLevel,
          reasons,
        });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["risk-dismissals"] });
    },
  });
}

/**
 * Compute risk scores for all reservations.
 * Returns a map of reservation_id → RiskScore.
 * Only non-completed/non-cancelled reservations get scored.
 */
export function useRiskScores(reservations: Reservation[]): Map<string, RiskScore> {
  const { data: dismissals = [] } = useRiskDismissals();

  return useMemo(() => {
    const scoreMap = new Map<string, RiskScore>();
    if (!reservations.length) return scoreMap;

    // Group reservations by client_id
    const byClient = new Map<string, Reservation[]>();
    for (const r of reservations) {
      const arr = byClient.get(r.client_id) || [];
      arr.push(r);
      byClient.set(r.client_id, arr);
    }

    // Build dismissal lookup: reservation_id → reasons[]
    const dismissalMap = new Map<string, string[]>();
    for (const d of dismissals) {
      dismissalMap.set(d.reservation_id, d.reasons);
    }

    const now = new Date();

    for (const r of reservations) {
      // Only score active/upcoming reservations
      if (r.status === "completed" || r.status === "cancelled") continue;

      const clientReservations = byClient.get(r.client_id) || [];
      const reasons: string[] = [];
      let level: RiskLevel | null = null;

      // HIGH: Check for previous no-shows (cancelled after start_date passed)
      const noShows = clientReservations.filter(
        (cr) =>
          cr.id !== r.id &&
          cr.status === "cancelled" &&
          new Date(cr.start_date) < now
      );
      if (noShows.length > 0) {
        const latestNoShow = noShows.sort(
          (a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime()
        )[0];
        reasons.push(
          `Previous no-show on ${format(parseISO(latestNoShow.start_date), "d MMM")}`
        );
        level = "high";
      }

      // HIGH: 2+ prior cancellations
      const cancellations = clientReservations.filter(
        (cr) => cr.id !== r.id && cr.status === "cancelled"
      );
      if (cancellations.length >= 2) {
        reasons.push(`${cancellations.length} previous cancellations`);
        level = "high";
      }

      // MEDIUM: modification_count > 2
      const modCount = (r as any).modification_count || 0;
      if (modCount > 2) {
        if (!level || level === "low") level = "medium";
        reasons.push(`Booking modified ${modCount} times`);
      }

      // LOW: last-minute booking (created <24h before start)
      const hoursBeforeStart = differenceInHours(
        parseISO(r.start_date),
        parseISO(r.created_at)
      );
      if (hoursBeforeStart < 24 && hoursBeforeStart >= 0) {
        if (!level) level = "low";
        if (hoursBeforeStart < 1) {
          reasons.push("Last-minute booking — booked less than 1 hour before rental");
        } else {
          reasons.push(
            `Last-minute booking — booked ${Math.round(hoursBeforeStart)} hours before rental`
          );
        }
      }

      if (level && reasons.length > 0) {
        // Check dismissal
        const dismissedReasons = dismissalMap.get(r.id);
        const isDismissed =
          dismissedReasons !== undefined &&
          reasons.length === dismissedReasons.length &&
          reasons.every((reason) => dismissedReasons.includes(reason));

        scoreMap.set(r.id, { level, reasons, dismissed: isDismissed });
      }
    }

    return scoreMap;
  }, [reservations, dismissals]);
}
