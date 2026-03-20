import { useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useDemo } from "@/contexts/DemoContext";
import { DemoNotice } from "@/components/demo/DemoNotice";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DashboardFinancialSummary } from "@/components/dashboard/DashboardFinancialSummary";
import { DashboardRevenueBreakdown } from "@/components/dashboard/DashboardRevenueBreakdown";
import { DashboardOccupancyBreakdown } from "@/components/dashboard/DashboardOccupancyBreakdown";
import { DashboardReservations } from "@/components/dashboard/DashboardReservations";
import { useVehicles } from "@/hooks/use-vehicles";
import { useUpdateVehicle } from "@/hooks/use-vehicles";
import { useReservations } from "@/hooks/use-reservations";
import { useClients } from "@/hooks/use-clients";
import { useInvoices } from "@/hooks/use-invoices";
import { useAllMaintenance } from "@/hooks/use-maintenance";
import { useDamageReports } from "@/hooks/use-damage-reports";
import { useAllVehicleInsurance } from "@/hooks/use-vehicle-insurance";
import { useAllVehicleRoadTax, getRoadTaxRenewalStatus } from "@/hooks/use-vehicle-road-tax";
import { useAllVehiclePeriodicInspections, getInspectionExpiryStatus } from "@/hooks/use-vehicle-periodic-inspections";
import { useBusinessSettings } from "@/hooks/use-settings";
import { checkMaintenanceStatus } from "@/hooks/use-maintenance";
import { useTenant } from "@/contexts/TenantContext";
import { Wrench, AlertTriangle, Receipt, ClipboardCheck, ExternalLink, CheckCircle2, Calendar } from "lucide-react";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isWithinInterval, min, max } from "date-fns";
import { toast } from "sonner";

const Dashboard = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { tenantSlug } = useTenant();
  const { isDemo } = useDemo();
  const { data: vehicles = [], isLoading: vehiclesLoading } = useVehicles();
  const updateVehicle = useUpdateVehicle();
  const { data: reservations = [], isLoading: reservationsLoading } = useReservations();
  const { data: clients = [] } = useClients();
  const { data: invoices = [] } = useInvoices();
  const { data: maintenance = [] } = useAllMaintenance();
  const { data: damageReports = [] } = useDamageReports();
  const { data: insurances = [] } = useAllVehicleInsurance();
  const { data: roadTaxPayments = [] } = useAllVehicleRoadTax();
  const { data: periodicInspections = [] } = useAllVehiclePeriodicInspections();
  const { data: settings = [] } = useBusinessSettings();

  const goToVehicle = (vehicleId: string) => {
    navigate(`/${tenantSlug}/admin/fleet?vehicle=${vehicleId}`);
  };

  const markAvailable = async (vehicleId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    // Check for other active reservations before marking available
    const now = new Date().toISOString();
    const { data: activeRes } = await supabase
      .from("reservations")
      .select("id")
      .eq("vehicle_id", vehicleId)
      .in("status", ["active", "confirmed"])
      .lte("start_date", now)
      .gte("end_date", now)
      .limit(1);

    if (activeRes && activeRes.length > 0) {
      toast.error("Cannot mark as available — vehicle has active reservations");
      return;
    }

    updateVehicle.mutate(
      { id: vehicleId, status: "available" },
      { onSuccess: () => toast.success(t("fleet.status.available")) }
    );
  };

  const intervalSetting = settings.find((s) => s.key === "maintenance_interval_km");
  const reminderSetting = settings.find((s) => s.key === "maintenance_reminder_km");
  const intervalKm = parseInt(intervalSetting?.value || "10000");
  const reminderKm = parseInt(reminderSetting?.value || "1000");

  // Calculate financial totals
  const financials = useMemo(() => {
    // Total income from paid invoices (exclude settlements to prevent double-counting)
    const paidInvoiceIncome = invoices
      .filter((i) => i.payment_status === "paid" && i.invoice_type !== "settlement")
      .reduce((sum, i) => sum + i.total_amount, 0);

    // Subtract refunded invoices from income
    const refundedTotal = invoices
      .filter((i) => (i.payment_status as string) === "refunded" && i.invoice_type !== "settlement")
      .reduce((sum, i) => sum + i.total_amount, 0);

    // Total booked revenue from all non-cancelled reservations (includes pending/confirmed/active/completed)
    const totalBookedRevenue = reservations
      .filter((r) => r.status !== "cancelled")
      .reduce((sum, r) => sum + r.total_amount, 0);

    // Income from sold vehicles
    const soldVehicleIncome = vehicles
      .filter((v) => v.status === "sold" && v.sold_amount)
      .reduce((sum, v) => sum + (v.sold_amount || 0), 0);

    // Use the higher of paid invoices or booked revenue as income indicator, plus sold vehicle income, minus refunds
    const totalIncome = Math.max(paidInvoiceIncome, totalBookedRevenue) + soldVehicleIncome - refundedTotal;
    const paidPercentage = totalIncome > 0 ? Math.round((paidInvoiceIncome / totalIncome) * 100) : 0;

    // Total maintenance costs
    const maintenanceCosts = maintenance.reduce((sum, m) => sum + (m.cost || 0), 0);

    // Total damage repair costs (all damages with a repair cost)
    const damageRepairCosts = damageReports
      .reduce((sum, d) => sum + (d.repair_cost || 0), 0);

    // Total insurance premiums
    const insuranceCosts = insurances.reduce((sum, i) => sum + (i.premium_amount || 0), 0);

    // Total road tax payments
    const roadTaxCosts = roadTaxPayments.reduce((sum, rt) => sum + (rt.amount || 0), 0);

    const totalCosts = maintenanceCosts + damageRepairCosts + insuranceCosts + roadTaxCosts;

    // Total coupon discounts given
    const totalCouponDiscounts = reservations
      .filter((r) => r.status !== "cancelled" && (r.coupon_discount_amount || 0) > 0)
      .reduce((sum, r) => sum + (r.coupon_discount_amount || 0), 0);

    return { totalIncome, totalCosts, paidInvoiceIncome, totalBookedRevenue, paidPercentage, totalCouponDiscounts };
  }, [invoices, reservations, maintenance, damageReports, insurances, roadTaxPayments, vehicles]);

  // Calculate revenue breakdown by car model
  const modelFinancials = useMemo(() => {
    // Create a map of vehicle_id to car_model info
    const vehicleModelMap = new Map(
      vehicles.map((v) => [
        v.id,
        {
          modelId: v.car_model_id,
          brand: v.car_models?.brand || "Unknown",
          model: v.car_models?.model || "Unknown",
          licensePlate: v.license_plate,
        },
      ])
    );

    // Create reservation to vehicle mapping
    const reservationVehicleMap = new Map(
      reservations.map((r) => [r.id, r.vehicle_id])
    );

    // Calculate income per vehicle from paid invoices (exclude settlements)
    const vehicleIncome = new Map<string, number>();
    invoices
      .filter((i) => i.payment_status === "paid" && i.invoice_type !== "settlement")
      .forEach((invoice) => {
        const vehicleId = reservationVehicleMap.get(invoice.reservation_id);
        if (vehicleId) {
          vehicleIncome.set(
            vehicleId,
            (vehicleIncome.get(vehicleId) || 0) + invoice.total_amount
          );
        }
      });

    // Calculate costs per vehicle from maintenance
    const vehicleCosts = new Map<string, number>();
    maintenance.forEach((m) => {
      vehicleCosts.set(
        m.vehicle_id,
        (vehicleCosts.get(m.vehicle_id) || 0) + (m.cost || 0)
      );
    });

    // Add damage repair costs per vehicle
    damageReports
      .forEach((d) => {
        vehicleCosts.set(
          d.vehicle_id,
          (vehicleCosts.get(d.vehicle_id) || 0) + (d.repair_cost || 0)
        );
      });

    // Add insurance costs per vehicle
    insurances.forEach((i) => {
      vehicleCosts.set(
        i.vehicle_id,
        (vehicleCosts.get(i.vehicle_id) || 0) + (i.premium_amount || 0)
      );
    });

    // Add road tax costs per vehicle
    roadTaxPayments.forEach((rt) => {
      vehicleCosts.set(
        rt.vehicle_id,
        (vehicleCosts.get(rt.vehicle_id) || 0) + (rt.amount || 0)
      );
    });

    // Group by car model
    const modelMap = new Map<
      string,
      {
        modelId: string;
        brand: string;
        model: string;
        income: number;
        costs: number;
        vehicles: Array<{
          vehicleId: string;
          licensePlate: string;
          income: number;
          costs: number;
        }>;
      }
    >();

    vehicles.forEach((vehicle) => {
      const modelInfo = vehicleModelMap.get(vehicle.id);
      if (!modelInfo) return;

      const income = (vehicleIncome.get(vehicle.id) || 0) + (vehicle.sold_amount || 0);
      const costs = vehicleCosts.get(vehicle.id) || 0;

      if (!modelMap.has(modelInfo.modelId)) {
        modelMap.set(modelInfo.modelId, {
          modelId: modelInfo.modelId,
          brand: modelInfo.brand,
          model: modelInfo.model,
          income: 0,
          costs: 0,
          vehicles: [],
        });
      }

      const modelData = modelMap.get(modelInfo.modelId)!;
      modelData.income += income;
      modelData.costs += costs;
      modelData.vehicles.push({
        vehicleId: vehicle.id,
        licensePlate: vehicle.license_plate,
        income,
        costs,
      });
    });

    // Sort by income descending
    return Array.from(modelMap.values()).sort((a, b) => b.income - a.income);
  }, [vehicles, reservations, invoices, maintenance, damageReports, insurances, roadTaxPayments]);

  // Calculate occupancy breakdown by car model for current month
  const { modelOccupancy, occupancyPeriodLabel } = useMemo(() => {
    const now = new Date();
    const periodStart = startOfMonth(now);
    const periodEnd = endOfMonth(now);
    const totalDaysInPeriod = eachDayOfInterval({ start: periodStart, end: periodEnd }).length;
    const label = format(periodStart, "MMMM yyyy");

    // Count days per vehicle, split by confirmed vs active/completed (rented)
    const vehicleConfirmedDays = new Map<string, Set<string>>();
    const vehicleRentedDays = new Map<string, Set<string>>();
    reservations
      .filter((r) => ["confirmed", "active", "completed"].includes(r.status))
      .forEach((r) => {
        const rStart = max([new Date(r.start_date), periodStart]);
        const rEnd = min([new Date(r.end_date), periodEnd]);
        if (rStart > rEnd) return;

        const isRented = r.status === "active" || r.status === "completed";
        const targetMap = isRented ? vehicleRentedDays : vehicleConfirmedDays;

        if (!targetMap.has(r.vehicle_id)) {
          targetMap.set(r.vehicle_id, new Set());
        }
        const days = targetMap.get(r.vehicle_id)!;
        eachDayOfInterval({ start: rStart, end: rEnd }).forEach((d) =>
          days.add(format(d, "yyyy-MM-dd"))
        );
      });

    // Count maintenance days per vehicle (each service_date as 1 day)
    const vehicleMaintenanceDays = new Map<string, Set<string>>();
    maintenance.forEach((m) => {
      const serviceDate = new Date(m.service_date);
      if (isWithinInterval(serviceDate, { start: periodStart, end: periodEnd })) {
        if (!vehicleMaintenanceDays.has(m.vehicle_id)) {
          vehicleMaintenanceDays.set(m.vehicle_id, new Set());
        }
        vehicleMaintenanceDays.get(m.vehicle_id)!.add(format(serviceDate, "yyyy-MM-dd"));
      }
    });

    // Group by car model
    const modelMap = new Map<
      string,
      {
        modelId: string;
        brand: string;
        model: string;
        vehicles: Array<{
          vehicleId: string;
          licensePlate: string;
          confirmedDays: number;
          rentedDays: number;
          maintenanceDays: number;
          totalDays: number;
          occupancy: number;
        }>;
      }
    >();

    vehicles.forEach((v) => {
      const modelId = v.car_model_id;
      const brand = v.car_models?.brand || "Unknown";
      const model = v.car_models?.model || "Unknown";

      const rentedSet = vehicleRentedDays.get(v.id) || new Set<string>();
      const confirmedSet = vehicleConfirmedDays.get(v.id) || new Set<string>();
      
      // Remove confirmed days that overlap with rented days (avoid double counting)
      const confirmedOnly = new Set<string>();
      confirmedSet.forEach((d) => {
        if (!rentedSet.has(d)) confirmedOnly.add(d);
      });

      const allBookedDays = new Set([...rentedSet, ...confirmedOnly]);

      // Exclude days already booked from maintenance
      const maintenanceSet = vehicleMaintenanceDays.get(v.id);
      let maintenanceOnly = 0;
      if (maintenanceSet) {
        maintenanceSet.forEach((d) => {
          if (!allBookedDays.has(d)) maintenanceOnly++;
        });
      }

      const occupiedDays = rentedSet.size + confirmedOnly.size + maintenanceOnly;
      const occupancy = totalDaysInPeriod > 0 ? (occupiedDays / totalDaysInPeriod) * 100 : 0;

      if (!modelMap.has(modelId)) {
        modelMap.set(modelId, { modelId, brand, model, vehicles: [] });
      }
      modelMap.get(modelId)!.vehicles.push({
        vehicleId: v.id,
        licensePlate: v.license_plate,
        confirmedDays: confirmedOnly.size,
        rentedDays: rentedSet.size,
        maintenanceDays: maintenanceOnly,
        totalDays: totalDaysInPeriod,
        occupancy,
      });
    });

    const result = Array.from(modelMap.values()).map((m) => ({
      ...m,
      avgOccupancy:
        m.vehicles.length > 0
          ? m.vehicles.reduce((sum, v) => sum + v.occupancy, 0) / m.vehicles.length
          : 0,
    }));

    // Sort by avg occupancy descending
    result.sort((a, b) => b.avgOccupancy - a.avgOccupancy);

    return { modelOccupancy: result, occupancyPeriodLabel: label };
  }, [vehicles, reservations, maintenance]);


  const availableVehicles = vehicles.filter((v) => v.status === "available").length;
  const activeReservations = reservations.filter((r) => r.status === "active").length;
  const vehiclesInMaintenance = vehicles.filter((v) => v.status === "maintenance");

  // Get vehicles needing maintenance (only if they have at least one maintenance record)
  const vehiclesWithMaintenance = new Set(maintenance.map((m) => m.vehicle_id));
  const vehiclesNeedingMaintenance = vehicles.filter((v) => {
    if (!vehiclesWithMaintenance.has(v.id)) return false;
    const status = checkMaintenanceStatus(
      v.mileage || 0,
      v.last_maintenance_km || 0,
      intervalKm,
      reminderKm
    );
    return status.needsMaintenance || status.isDueSoon;
  });

  // Get vehicles needing road tax renewal
  const vehiclesNeedingRoadTaxRenewal = useMemo(() => {
    // Group road tax payments by vehicle, get latest for each
    const latestByVehicle = new Map<string, typeof roadTaxPayments[0]>();
    roadTaxPayments.forEach((rt) => {
      const existing = latestByVehicle.get(rt.vehicle_id);
      if (!existing || new Date(rt.period_end) > new Date(existing.period_end)) {
        latestByVehicle.set(rt.vehicle_id, rt);
      }
    });

    return vehicles
      .map((v) => {
        const latestRoadTax = latestByVehicle.get(v.id);
        const status = getRoadTaxRenewalStatus(latestRoadTax);
        return {
          vehicle: v,
          latestRoadTax,
          status,
        };
      })
      .filter((item) => item.status.needsRenewal || item.status.renewalDueSoon);
  }, [vehicles, roadTaxPayments]);

  // Get vehicles needing periodic inspection
  const vehiclesNeedingInspection = useMemo(() => {
    const latestByVehicle = new Map<string, typeof periodicInspections[0]>();
    periodicInspections.forEach((pi) => {
      const existing = latestByVehicle.get(pi.vehicle_id);
      if (!existing || new Date(pi.expiry_date) > new Date(existing.expiry_date)) {
        latestByVehicle.set(pi.vehicle_id, pi);
      }
    });

    return vehicles
      .map((v) => {
        const latestInspection = latestByVehicle.get(v.id);
        const status = getInspectionExpiryStatus(latestInspection);
        return { vehicle: v, latestInspection, status };
      })
      .filter((item) => item.status.isExpired || item.status.expiringSoon);
  }, [vehicles, periodicInspections]);
  return (
    <AppLayout>
      <PageHeader
        title={t("dashboard.title")}
        description={t("dashboard.description")}
      />

      {/* Reservations Section - Activity Overview */}
      <div className="mb-8">
        <DashboardReservations
          reservations={reservations}
          isLoading={reservationsLoading}
        />
      </div>

      {isDemo && (
        <div className="mb-8">
          <DemoNotice />
        </div>
      )}

      {/* Alerts Section */}
      {(vehiclesNeedingMaintenance.length > 0 || vehiclesInMaintenance.length > 0 || vehiclesNeedingRoadTaxRenewal.length > 0 || vehiclesNeedingInspection.length > 0) && (
        <div className="mb-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* Road Tax Renewal Alerts */}
          {vehiclesNeedingRoadTaxRenewal.length > 0 && (
            <Card className="border-orange-500">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2 text-orange-600">
                  <Receipt className="h-4 w-4" />
                  Road Tax Renewal ({vehiclesNeedingRoadTaxRenewal.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {vehiclesNeedingRoadTaxRenewal.slice(0, 5).map((item) => (
                    <div
                      key={item.vehicle.id}
                      className="flex items-center justify-between text-sm p-2 rounded-lg bg-orange-50 dark:bg-orange-950/20 cursor-pointer hover:bg-orange-100 dark:hover:bg-orange-950/30 transition-colors"
                      onClick={() => goToVehicle(item.vehicle.id)}
                    >
                      <span className="font-medium flex items-center gap-1">
                        {item.vehicle.car_models?.brand} {item.vehicle.car_models?.model} - {item.vehicle.license_plate}
                        <ExternalLink className="h-3 w-3 opacity-50" />
                      </span>
                      <span className={item.status.needsRenewal ? "text-destructive font-semibold" : "text-orange-600"}>
                        {item.status.needsRenewal 
                          ? "Expired!" 
                          : item.status.nextPeriodStart 
                            ? format(item.status.nextPeriodStart, "MMM d")
                            : `${item.status.daysUntilRenewal}d`}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Periodic Inspection Alerts */}
          {vehiclesNeedingInspection.length > 0 && (
            <Card className="border-blue-500">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2 text-blue-600">
                  <ClipboardCheck className="h-4 w-4" />
                  Car Inspection ({vehiclesNeedingInspection.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {vehiclesNeedingInspection.slice(0, 5).map((item) => (
                    <div
                      key={item.vehicle.id}
                      className="flex items-center justify-between text-sm p-2 rounded-lg bg-blue-50 dark:bg-blue-950/20 cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-950/30 transition-colors"
                      onClick={() => goToVehicle(item.vehicle.id)}
                    >
                      <span className="font-medium flex items-center gap-1">
                        {item.vehicle.car_models?.brand} {item.vehicle.car_models?.model} - {item.vehicle.license_plate}
                        <ExternalLink className="h-3 w-3 opacity-50" />
                      </span>
                      <span className={item.status.isExpired ? "text-destructive font-semibold" : "text-blue-600"}>
                        {item.status.isExpired
                          ? "Expired!"
                          : `${item.status.daysUntilExpiry}d`}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Maintenance Alerts */}
          {vehiclesNeedingMaintenance.length > 0 && (
            <Card className="border-amber-500">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2 text-amber-600">
                  <AlertTriangle className="h-4 w-4" />
                  {t("fleet.maintenance")} ({vehiclesNeedingMaintenance.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {vehiclesNeedingMaintenance.slice(0, 5).map((v) => {
                    const status = checkMaintenanceStatus(
                      v.mileage || 0,
                      v.last_maintenance_km || 0,
                      intervalKm,
                      reminderKm
                    );
                    return (
                      <div
                        key={v.id}
                        className="flex items-center justify-between text-sm p-2 rounded-lg bg-amber-50 dark:bg-amber-950/20 cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-950/30 transition-colors"
                        onClick={() => goToVehicle(v.id)}
                      >
                        <span className="font-medium flex items-center gap-1">
                          {v.car_models?.brand} {v.car_models?.model} - {v.license_plate}
                          <ExternalLink className="h-3 w-3 opacity-50" />
                        </span>
                        <div className="flex items-center gap-2">
                          <span className={status.needsMaintenance ? "text-destructive font-semibold" : "text-amber-600"}>
                            {status.needsMaintenance ? "Overdue!" : `${status.kmRemaining.toLocaleString()} km`}
                          </span>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              goToVehicle(v.id);
                            }}
                          >
                            <Calendar className="h-3 w-3 mr-1" />
                            Schedule
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {vehiclesInMaintenance.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Wrench className="h-4 w-4" />
                  {t("fleet.status.maintenance")} ({vehiclesInMaintenance.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {vehiclesInMaintenance.slice(0, 5).map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between text-sm p-2 rounded-lg bg-muted cursor-pointer hover:bg-muted/80 transition-colors"
                      onClick={() => goToVehicle(v.id)}
                    >
                      <span className="font-medium flex items-center gap-1">
                        {v.car_models?.brand} {v.car_models?.model} - {v.license_plate}
                        <ExternalLink className="h-3 w-3 opacity-50" />
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-6 px-2 text-xs"
                        onClick={(e) => markAvailable(v.id, e)}
                        disabled={updateVehicle.isPending}
                      >
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                        Mark Available
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Financial Summary Stats */}
      <div className="mb-8">
        <DashboardFinancialSummary
          totalIncome={financials.totalIncome}
          totalCosts={financials.totalCosts}
          paidIncome={financials.paidInvoiceIncome}
          paidPercentage={financials.paidPercentage}
          availableVehicles={availableVehicles}
          totalVehicles={vehicles.length}
          activeReservations={activeReservations}
          totalReservations={reservations.length}
          totalClients={clients.length}
          totalCouponDiscounts={financials.totalCouponDiscounts}
          isLoading={vehiclesLoading || reservationsLoading}
        />
      </div>

      {/* Revenue Breakdown by Car Model */}
      <DashboardRevenueBreakdown
        modelFinancials={modelFinancials}
        isLoading={vehiclesLoading}
      />

      {/* Occupancy Breakdown by Car Model */}
      <div className="mt-6">
        <DashboardOccupancyBreakdown
          modelOccupancy={modelOccupancy}
          isLoading={vehiclesLoading}
          periodLabel={occupancyPeriodLabel}
        />
      </div>
    </AppLayout>
  );
};

export default Dashboard;
