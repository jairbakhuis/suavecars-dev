import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { DateRange } from "@/contexts/AnalyticsContext";
import { differenceInCalendarDays } from "date-fns";

const STALE_TIME = 5 * 60 * 1000;

export interface VehicleMileageRow {
  vehicleId: string;
  name: string;
  plate: string;
  category: string;
  totalKm: number;
  rentals: number;
  avgKmPerRental: number;
  avgKmPerDay: number;
}

export interface ReservationMileageRow {
  reservationId: string;
  reservationNumber: string;
  customerName: string;
  vehicleName: string;
  plate: string;
  startDate: string;
  endDate: string;
  days: number;
  startMileage: number;
  endMileage: number;
  km: number;
  kmPerDay: number;
}

export interface MileageAnalyticsData {
  totalKm: number;
  totalRentals: number;
  avgKmPerRental: number;
  avgKmPerDay: number;
  byVehicle: VehicleMileageRow[];
  byReservation: ReservationMileageRow[];
}

interface ContractRow {
  start_mileage: number | null;
  end_mileage: number | null;
  reservations: {
    id: string;
    reservation_number: string;
    start_date: string;
    end_date: string;
    status: string;
    tenant_id: string;
    clients: { first_name: string; last_name: string } | null;
    vehicles: {
      id: string;
      license_plate: string | null;
      car_models: { brand: string; model: string; category: string | null } | null;
    } | null;
  } | null;
}

export function useMileageAnalytics(dateRange: DateRange) {
  const { tenantId } = useTenant();

  return useQuery<MileageAnalyticsData | null>({
    queryKey: ["mileage-analytics", tenantId, dateRange.from.toISOString(), dateRange.to.toISOString()],
    enabled: !!tenantId,
    staleTime: STALE_TIME,
    queryFn: async () => {
      if (!tenantId) return null;

      // Pull contracts with start AND end mileage for completed reservations whose end_date falls in range
      const { data, error } = await supabase
        .from("contracts")
        .select(`
          start_mileage,
          end_mileage,
          reservations!inner (
            id,
            reservation_number,
            start_date,
            end_date,
            status,
            tenant_id,
            clients ( first_name, last_name ),
            vehicles (
              id,
              license_plate,
              car_models ( brand, model, category )
            )
          )
        `)
        .eq("tenant_id", tenantId)
        .not("start_mileage", "is", null)
        .not("end_mileage", "is", null)
        .gte("reservations.end_date", dateRange.from.toISOString())
        .lte("reservations.end_date", dateRange.to.toISOString())
        .eq("reservations.status", "completed");

      if (error) throw error;

      const rows = (data ?? []) as unknown as ContractRow[];

      const reservationRows: ReservationMileageRow[] = [];
      const vehicleMap = new Map<string, {
        name: string; plate: string; category: string;
        totalKm: number; rentals: number; totalDays: number;
      }>();

      let totalKm = 0;
      let totalDays = 0;

      for (const c of rows) {
        const r = c.reservations;
        if (!r || c.start_mileage == null || c.end_mileage == null) continue;
        const km = Math.max(0, Number(c.end_mileage) - Number(c.start_mileage));
        if (km <= 0) continue;

        const days = Math.max(1, differenceInCalendarDays(new Date(r.end_date), new Date(r.start_date)));
        const customerName = r.clients
          ? `${r.clients.first_name} ${r.clients.last_name}`.trim()
          : "—";
        const vehicleName = r.vehicles?.car_models
          ? `${r.vehicles.car_models.brand} ${r.vehicles.car_models.model}`
          : "—";
        const plate = r.vehicles?.license_plate ?? "—";
        const category = r.vehicles?.car_models?.category ?? "—";

        reservationRows.push({
          reservationId: r.id,
          reservationNumber: r.reservation_number,
          customerName,
          vehicleName,
          plate,
          startDate: r.start_date,
          endDate: r.end_date,
          days,
          startMileage: Number(c.start_mileage),
          endMileage: Number(c.end_mileage),
          km,
          kmPerDay: Math.round(km / days),
        });

        totalKm += km;
        totalDays += days;

        if (r.vehicles?.id) {
          const existing = vehicleMap.get(r.vehicles.id) ?? {
            name: vehicleName, plate, category,
            totalKm: 0, rentals: 0, totalDays: 0,
          };
          existing.totalKm += km;
          existing.rentals += 1;
          existing.totalDays += days;
          vehicleMap.set(r.vehicles.id, existing);
        }
      }

      const byVehicle: VehicleMileageRow[] = Array.from(vehicleMap.entries())
        .map(([vehicleId, v]) => ({
          vehicleId,
          name: v.name,
          plate: v.plate,
          category: v.category,
          totalKm: v.totalKm,
          rentals: v.rentals,
          avgKmPerRental: Math.round(v.totalKm / v.rentals),
          avgKmPerDay: Math.round(v.totalKm / Math.max(1, v.totalDays)),
        }))
        .sort((a, b) => b.totalKm - a.totalKm);

      byReservation: reservationRows.sort((a, b) => b.km - a.km);

      const totalRentals = reservationRows.length;

      return {
        totalKm,
        totalRentals,
        avgKmPerRental: totalRentals ? Math.round(totalKm / totalRentals) : 0,
        avgKmPerDay: totalDays ? Math.round(totalKm / totalDays) : 0,
        byVehicle,
        byReservation: reservationRows.sort((a, b) => b.km - a.km),
      };
    },
  });
}
