import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { Vehicle } from "./use-vehicles";

export interface VehicleFinancialMetrics {
  // Asset
  purchasePrice: number | null;
  purchaseDate: string | null;
  residualValue: number | null;
  depreciationYears: number | null;
  yearsOwned: number;
  annualDepreciation: number;
  totalDepreciation: number;
  currentValue: number | null; // book value
  // Revenue
  totalRevenue: number;
  rentalCount: number;
  // Costs
  totalMaintenanceCost: number;
  maintenancePctOfPurchase: number;
  // Net
  netPosition: number;
  // Sell signals
  sellRecommended: boolean;
  sellReasons: string[];
}

/** Pure calculation helper used by per-vehicle and fleet-wide hooks. */
export function computeVehicleFinancials(
  vehicle: Pick<
    Vehicle,
    | "purchase_price"
    | "purchase_date"
    | "residual_value"
    | "depreciation_years"
    | "sell_recommended"
    | "sell_recommended_reasons"
  >,
  totalRevenue: number,
  totalMaintenanceCost: number,
  rentalCount: number,
): VehicleFinancialMetrics {
  const purchasePrice = vehicle.purchase_price ?? null;
  const residualValue = vehicle.residual_value ?? 0;
  const depreciationYears = vehicle.depreciation_years ?? 0;
  const purchaseDate = vehicle.purchase_date ?? null;

  let yearsOwned = 0;
  if (purchaseDate) {
    const ms = Date.now() - new Date(purchaseDate).getTime();
    yearsOwned = Math.max(0, ms / (1000 * 60 * 60 * 24 * 365.25));
  }

  let annualDepreciation = 0;
  let currentValue: number | null = null;
  let totalDepreciation = 0;

  if (purchasePrice && depreciationYears > 0) {
    annualDepreciation = (purchasePrice - residualValue) / depreciationYears;
    totalDepreciation = Math.min(annualDepreciation * yearsOwned, purchasePrice - residualValue);
    currentValue = Math.max(purchasePrice - totalDepreciation, residualValue);
  } else if (purchasePrice) {
    currentValue = purchasePrice;
  }

  const maintenancePctOfPurchase =
    purchasePrice && purchasePrice > 0 ? (totalMaintenanceCost / purchasePrice) * 100 : 0;

  const netPosition = totalRevenue - totalMaintenanceCost - totalDepreciation;

  let sellReasons: string[] = [];
  const raw = vehicle.sell_recommended_reasons;
  if (Array.isArray(raw)) {
    sellReasons = raw.filter((r): r is string => typeof r === "string");
  }

  return {
    purchasePrice,
    purchaseDate,
    residualValue,
    depreciationYears,
    yearsOwned,
    annualDepreciation,
    totalDepreciation,
    currentValue,
    totalRevenue,
    rentalCount,
    totalMaintenanceCost,
    maintenancePctOfPurchase,
    netPosition,
    sellRecommended: !!vehicle.sell_recommended,
    sellReasons,
  };
}

/** Per-vehicle financials: pulls maintenance + paid rental invoices for this vehicle. */
export function useVehicleFinancials(vehicle: Vehicle | null | undefined) {
  const { tenantId } = useTenant();
  const vehicleId = vehicle?.id;

  const maintenanceQuery = useQuery({
    queryKey: ["vehicle-maintenance-cost", vehicleId],
    enabled: !!vehicleId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicle_maintenance")
        .select("cost, service_date, description, maintenance_type")
        .eq("vehicle_id", vehicleId!)
        .order("service_date", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const revenueQuery = useQuery({
    queryKey: ["vehicle-rental-revenue", vehicleId, tenantId],
    enabled: !!vehicleId,
    queryFn: async () => {
      // Paid rental invoices attributed via reservations.vehicle_id
      const { data, error } = await supabase
        .from("invoices")
        .select("id, total_amount, payment_status, invoice_type, reservations!inner(vehicle_id)")
        .eq("invoice_type", "rental")
        .eq("payment_status", "paid")
        .eq("reservations.vehicle_id", vehicleId!);
      if (error) throw error;
      return data ?? [];
    },
  });

  const maintenanceList = maintenanceQuery.data ?? [];
  const totalMaintenanceCost = maintenanceList
    .filter((m) => m.maintenance_type === "preventive" || m.maintenance_type === "repair")
    .reduce((sum, m) => sum + Number(m.cost || 0), 0);

  const revenueRows = revenueQuery.data ?? [];
  const totalRevenue = revenueRows.reduce((sum, r) => sum + Number(r.total_amount || 0), 0);
  const rentalCount = revenueRows.length;

  const metrics = useMemo(() => {
    if (!vehicle) return null;
    return computeVehicleFinancials(vehicle, totalRevenue, totalMaintenanceCost, rentalCount);
  }, [vehicle, totalRevenue, totalMaintenanceCost, rentalCount]);

  return {
    metrics,
    maintenanceList,
    isLoading: maintenanceQuery.isLoading || revenueQuery.isLoading,
  };
}

export interface FleetVehicleRow {
  vehicle: Vehicle;
  metrics: VehicleFinancialMetrics;
}

/** Fleet-wide financials: one query each for maintenance + rental revenue, grouped by vehicle. */
export function useFleetFinancials() {
  const { tenantId } = useTenant();

  const vehiclesQ = useQuery({
    queryKey: ["fleet-financials-vehicles", tenantId],
    enabled: !!tenantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicles")
        .select("*, car_models(brand, model, daily_rate)")
        .eq("tenant_id", tenantId!);
      if (error) throw error;
      return (data ?? []) as Vehicle[];
    },
  });

  const maintenanceQ = useQuery({
    queryKey: ["fleet-financials-maintenance", tenantId],
    enabled: !!tenantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicle_maintenance")
        .select("vehicle_id, cost, maintenance_type")
        .eq("tenant_id", tenantId!);
      if (error) throw error;
      return data ?? [];
    },
  });

  const revenueQ = useQuery({
    queryKey: ["fleet-financials-revenue", tenantId],
    enabled: !!tenantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invoices")
        .select("id, total_amount, payment_status, invoice_type, reservations!inner(vehicle_id)")
        .eq("tenant_id", tenantId!)
        .eq("invoice_type", "rental")
        .eq("payment_status", "paid");
      if (error) throw error;
      return data ?? [];
    },
  });

  const rows: FleetVehicleRow[] = useMemo(() => {
    const vehicles = vehiclesQ.data ?? [];
    const maintByVehicle = new Map<string, number>();
    for (const m of maintenanceQ.data ?? []) {
      if (m.maintenance_type !== "preventive" && m.maintenance_type !== "repair") continue;
      maintByVehicle.set(m.vehicle_id, (maintByVehicle.get(m.vehicle_id) ?? 0) + Number(m.cost || 0));
    }
    const revenueByVehicle = new Map<string, { total: number; count: number }>();
    for (const inv of revenueQ.data ?? []) {
      const vid = (inv.reservations as { vehicle_id?: string } | null)?.vehicle_id;
      if (!vid) continue;
      const cur = revenueByVehicle.get(vid) ?? { total: 0, count: 0 };
      cur.total += Number(inv.total_amount || 0);
      cur.count += 1;
      revenueByVehicle.set(vid, cur);
    }
    return vehicles.map((v) => {
      const rev = revenueByVehicle.get(v.id) ?? { total: 0, count: 0 };
      const maint = maintByVehicle.get(v.id) ?? 0;
      return { vehicle: v, metrics: computeVehicleFinancials(v, rev.total, maint, rev.count) };
    });
  }, [vehiclesQ.data, maintenanceQ.data, revenueQ.data]);

  const totals = useMemo(() => {
    let fleetValue = 0;
    let totalRevenue = 0;
    let totalCosts = 0;
    let totalDepreciation = 0;
    let sellRecommendedCount = 0;
    for (const r of rows) {
      if (r.vehicle.status !== "sold") {
        fleetValue += r.metrics.currentValue ?? 0;
      }
      totalRevenue += r.metrics.totalRevenue;
      totalCosts += r.metrics.totalMaintenanceCost;
      totalDepreciation += r.metrics.totalDepreciation;
      if (r.metrics.sellRecommended) sellRecommendedCount += 1;
    }
    const netPosition = totalRevenue - totalCosts - totalDepreciation;
    return { fleetValue, totalRevenue, totalCosts, totalDepreciation, netPosition, sellRecommendedCount };
  }, [rows]);

  return {
    rows,
    totals,
    isLoading: vehiclesQ.isLoading || maintenanceQ.isLoading || revenueQ.isLoading,
  };
}
