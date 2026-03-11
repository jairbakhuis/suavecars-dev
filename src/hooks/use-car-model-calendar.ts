import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { startOfMonth, endOfMonth, addMonths, eachDayOfInterval, isSameDay, startOfDay, endOfDay } from "date-fns";
import { getBufferedEndTime } from "@/lib/buffer-utils";

export interface DayAvailability {
  date: Date;
  available: boolean;
  totalVehicles: number;
  availableCount: number;
}

// Fetch calendar availability for a car model over a month range
export function useCarModelCalendarAvailability(
  modelId: string | undefined,
  viewMonth: Date,
  tenantId?: string | null
) {
  const monthStart = startOfMonth(viewMonth);
  const monthEnd = endOfMonth(addMonths(viewMonth, 1)); // Fetch 2 months

  return useQuery({
    queryKey: ["car-model-calendar", modelId, monthStart.toISOString(), tenantId],
    queryFn: async (): Promise<DayAvailability[]> => {
      if (!modelId) return [];

      // Fetch buffer settings
      let bufferHours = 0;
      let closingTime: string | null = null;
      let openingTime: string | null = null;
      
      if (tenantId) {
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
      }

      // Get all vehicles of this model for the current tenant
      let vehiclesQuery = supabase
        .from("vehicles")
        .select("id, status, status_start_date, status_end_date")
        .eq("car_model_id", modelId)
        .neq("status", "sold");

      if (tenantId) {
        vehiclesQuery = vehiclesQuery.eq("tenant_id", tenantId);
      }

      const { data: vehicles, error: vehiclesError } = await vehiclesQuery;

      if (vehiclesError) throw vehiclesError;
      if (!vehicles || vehicles.length === 0) {
        return eachDayOfInterval({ start: monthStart, end: monthEnd }).map((date) => ({
          date,
          available: false,
          totalVehicles: 0,
          availableCount: 0,
        }));
      }

      const vehicleIds = vehicles.map((v) => v.id);

      // Fetch wider range to account for buffer
      const fetchStart = new Date(monthStart);
      fetchStart.setDate(fetchStart.getDate() - 2);

      // Get all reservations for these vehicles in the date range
      const { data: reservations, error: resError } = await supabase
        .from("reservations")
        .select("vehicle_id, start_date, end_date")
        .in("vehicle_id", vehicleIds)
        .not("status", "in", '("cancelled","completed")')
        .gte("end_date", fetchStart.toISOString())
        .lte("start_date", monthEnd.toISOString());

      if (resError) throw resError;

      // Build availability for each day
      const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
      const today = startOfDay(new Date());
      
      return days.map((date) => {
        const reservedOnDay = new Set<string>();
        const dayStart = startOfDay(date);
        const dayEnd = endOfDay(date);
        
        reservations?.forEach((res) => {
          const resStart = new Date(res.start_date);
          const resEnd = new Date(res.end_date);
          const bufferedEnd = getBufferedEndTime(resEnd, bufferHours, closingTime, openingTime);

          // A calendar day is unavailable if the vehicle is occupied at any point during that day.
          if (resStart <= dayEnd && bufferedEnd > dayStart) {
            reservedOnDay.add(res.vehicle_id);
          }
        });

        vehicles.forEach((vehicle) => {
          if (!["maintenance", "reserved"].includes(vehicle.status)) return;

          if (!vehicle.status_end_date) {
            reservedOnDay.add(vehicle.id);
            return;
          }

          const statusStart = vehicle.status_start_date
            ? startOfDay(new Date(vehicle.status_start_date))
            : today;
          const statusEnd = endOfDay(new Date(vehicle.status_end_date));

          if (statusEnd < today) return;

          if (statusStart <= dayEnd && statusEnd >= dayStart) {
            reservedOnDay.add(vehicle.id);
          }
        });

        const availableCount = vehicles.length - reservedOnDay.size;
        
        return {
          date,
          available: availableCount > 0,
          totalVehicles: vehicles.length,
          availableCount,
        };
      });
    },
    enabled: !!modelId,
    staleTime: 30000,
  });
}

// Helper to check if a date range is available
export function isRangeAvailable(
  availability: DayAvailability[] | undefined,
  startDate: Date | undefined,
  endDate: Date | undefined
): boolean {
  if (!availability || !startDate || !endDate) return false;
  
  const daysInRange = eachDayOfInterval({ start: startDate, end: endDate });
  
  return daysInRange.every((day) => {
    const dayAvail = availability.find((a) => isSameDay(a.date, day));
    return dayAvail?.available ?? false;
  });
}
