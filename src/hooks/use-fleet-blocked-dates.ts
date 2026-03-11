import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { startOfMonth, endOfMonth, addMonths, eachDayOfInterval } from "date-fns";
import { useTenant } from "@/contexts/TenantContext";
import { getBufferedEndTime } from "@/lib/buffer-utils";

/**
 * Returns an array of fully-blocked dates for a tenant's entire fleet.
 * A date is "blocked" when every vehicle is booked on that day (0 available).
 * Fetches 2 months of data (current view month + next) in a single call.
 * Cached per tenant per month — only refetches on month change.
 */
export function useFleetBlockedDates(viewMonth: Date, tenantId?: string | null) {
  const monthStart = startOfMonth(viewMonth);
  const monthEnd = endOfMonth(addMonths(viewMonth, 1));

  return useQuery({
    queryKey: ["fleet-blocked-dates", tenantId, monthStart.toISOString()],
    queryFn: async (): Promise<Date[]> => {
      if (!tenantId) return [];

      // 1. Fetch buffer settings
      let bufferHours = 0;
      let closingTime: string | null = null;
      let openingTime: string | null = null;

      const { data: bufferSetting } = await supabase
        .from("business_settings")
        .select("value")
        .eq("tenant_id", tenantId)
        .eq("key", "operational_buffer_hours")
        .maybeSingle();

      bufferHours = parseFloat(bufferSetting?.value || "0") || 0;

      if (bufferHours > 0) {
        const { data: locations } = await supabase
          .from("pickup_locations")
          .select("opening_time, closing_time")
          .eq("tenant_id", tenantId)
          .eq("is_active", true)
          .limit(1);

        if (locations && locations.length > 0) {
          openingTime = locations[0].opening_time;
          closingTime = locations[0].closing_time;
        }
      }

      // 2. Get all non-maintenance, non-sold vehicles
      const { data: vehicles, error: vErr } = await supabase
        .from("vehicles")
        .select("id")
        .eq("tenant_id", tenantId)
        .neq("status", "sold");

      if (vErr) throw vErr;
      if (!vehicles || vehicles.length === 0) {
        // No vehicles at all → every day is blocked
        return eachDayOfInterval({ start: monthStart, end: monthEnd });
      }

      const vehicleIds = vehicles.map((v) => v.id);

      // 3. Fetch reservations in wider range (to account for buffer)
      const fetchStart = new Date(monthStart);
      fetchStart.setDate(fetchStart.getDate() - 2);

      const { data: reservations, error: rErr } = await supabase
        .from("reservations")
        .select("vehicle_id, start_date, end_date")
        .in("vehicle_id", vehicleIds)
        .not("status", "in", '("cancelled","completed")')
        .gte("end_date", fetchStart.toISOString())
        .lte("start_date", monthEnd.toISOString());

      if (rErr) throw rErr;

      // Also check vehicles with maintenance/reserved status that have date ranges
      const { data: statusBlocked } = await supabase
        .from("vehicles")
        .select("id, status, status_start_date, status_end_date")
        .eq("tenant_id", tenantId)
        .in("status", ["maintenance", "reserved"])
        .neq("status", "sold");

      // 4. For each day, count available vehicles
      const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
      const blockedDates: Date[] = [];

      for (const date of days) {
        const reservedOnDay = new Set<string>();

        // Check reservation overlaps
        reservations?.forEach((res) => {
          const resStart = new Date(res.start_date);
          resStart.setUTCHours(0, 0, 0, 0);
          const resEnd = new Date(res.end_date);
          const bufferedEnd = getBufferedEndTime(resEnd, bufferHours, closingTime, openingTime);
          bufferedEnd.setUTCHours(23, 59, 59, 999);

          const checkDate = new Date(date);
          checkDate.setUTCHours(12, 0, 0, 0);

          if (checkDate >= resStart && checkDate <= bufferedEnd) {
            reservedOnDay.add(res.vehicle_id);
          }
        });

        // Check status-blocked vehicles
        statusBlocked?.forEach((v) => {
          if (v.status_end_date) {
            const statusEnd = new Date(v.status_end_date);
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            if (statusEnd < today) return; // Expired status

            const statusStart = v.status_start_date ? new Date(v.status_start_date) : new Date();
            const checkDate = new Date(date);
            checkDate.setHours(12, 0, 0, 0);
            statusStart.setHours(0, 0, 0, 0);
            statusEnd.setHours(23, 59, 59, 999);

            if (checkDate >= statusStart && checkDate <= statusEnd) {
              reservedOnDay.add(v.id);
            }
          } else {
            // No end date = indefinitely blocked
            reservedOnDay.add(v.id);
          }
        });

        const availableCount = vehicles.length - reservedOnDay.size;
        if (availableCount <= 0) {
          blockedDates.push(date);
        }
      }

      return blockedDates;
    },
    enabled: !!tenantId,
    staleTime: 30000,
  });
}

/**
 * Wrapper that uses TenantContext automatically (for public pages).
 */
export function usePublicFleetBlockedDates(viewMonth: Date) {
  const { tenantId } = useTenant();
  return useFleetBlockedDates(viewMonth, tenantId);
}
