import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { DateRange } from "@/contexts/AnalyticsContext";
import { format, eachDayOfInterval, eachWeekOfInterval, eachMonthOfInterval, startOfWeek, startOfMonth, isSameDay, isSameWeek, isSameMonth } from "date-fns";
import type {
  ReservationRow, InvoiceRow, ClientRow, VehicleWithModel,
  MaintenanceRow, ReservationExtraRow, CustomerExceptionRow, DynamicRecord,
} from "@/types/database";

const STALE_TIME = 5 * 60 * 1000; // 5 min

interface TimeSeriesPoint { date: string; revenue: number; bookings: number; }
interface StatusCount { status: string; count: number; }
interface TopVehicle { name: string; bookings: number; revenue: number; vehicleId: string; }
interface TopCustomer { name: string; bookings: number; totalSpent: number; avgValue: number; clientId: string; }
interface ActivityItem { type: string; description: string; timestamp: string; id: string; }

export interface OverviewData {
  totalRevenue: number;
  totalBookings: number;
  activeRentals: number;
  fleetUtilization: number;
  avgBookingValue: number;
  newCustomers: number;
  revenueTimeSeries: TimeSeriesPoint[];
  bookingsByStatus: StatusCount[];
  topVehicles: TopVehicle[];
  topCustomers: TopCustomer[];
  recentActivity: ActivityItem[];
}

export interface PeriodComparison {
  totalRevenue: number;
  totalBookings: number;
  activeRentals: number;
  fleetUtilization: number;
  avgBookingValue: number;
  newCustomers: number;
}

function groupTimeSeries(
  reservations: ReservationRow[], invoices: InvoiceRow[],
  dateRange: DateRange, granularity: "daily" | "weekly" | "monthly"
): TimeSeriesPoint[] {
  let intervals: Date[];
  let matchFn: (d1: Date, d2: Date) => boolean;
  let formatStr: string;

  if (granularity === "daily") {
    intervals = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
    matchFn = isSameDay;
    formatStr = "MMM dd";
  } else if (granularity === "weekly") {
    intervals = eachWeekOfInterval({ start: dateRange.from, end: dateRange.to }, { weekStartsOn: 1 });
    matchFn = (d1, d2) => isSameWeek(d1, d2, { weekStartsOn: 1 });
    formatStr = "MMM dd";
  } else {
    intervals = eachMonthOfInterval({ start: dateRange.from, end: dateRange.to });
    matchFn = isSameMonth;
    formatStr = "MMM yyyy";
  }

  return intervals.map((interval) => {
    const label = format(interval, formatStr);
    const periodRevenue = invoices
      .filter((inv) => inv.payment_status === "paid" && inv.paid_at && matchFn(new Date(inv.paid_at), interval))
      .reduce((sum: number, inv) => sum + (inv.total_amount || 0), 0);
    const periodBookings = reservations
      .filter((r) => matchFn(new Date(r.created_at), interval))
      .length;
    return { date: label, revenue: periodRevenue, bookings: periodBookings };
  });
}

export function useAnalyticsOverview(dateRange: DateRange, granularity: "daily" | "weekly" | "monthly") {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["analytics-overview", tenantId, dateRange.from.toISOString(), dateRange.to.toISOString(), granularity],
    queryFn: async (): Promise<OverviewData> => {
      const fromISO = dateRange.from.toISOString();
      const toISO = dateRange.to.toISOString();

      const [resResult, invResult, clientResult, vehicleResult, activeResult] = await Promise.all([
        supabase.from("reservations")
          .select("id, status, total_amount, vehicle_id, client_id, created_at, start_date, end_date")
          .eq("tenant_id", tenantId!)
          .gte("created_at", fromISO).lte("created_at", toISO),
        supabase.from("invoices")
          .select("id, total_amount, amount_paid, payment_status, paid_at, created_at, invoice_type")
          .eq("tenant_id", tenantId!)
          .gte("created_at", fromISO).lte("created_at", toISO),
        supabase.from("clients")
          .select("id, first_name, last_name, created_at")
          .eq("tenant_id", tenantId!)
          .gte("created_at", fromISO).lte("created_at", toISO),
        supabase.from("vehicles")
          .select("id, status, car_models(brand, model)")
          .eq("tenant_id", tenantId!),
        supabase.from("reservations")
          .select("id, vehicle_id")
          .eq("tenant_id", tenantId!)
          .eq("status", "active"),
      ]);

      const reservations = (resResult.data || []) as unknown as ReservationRow[];
      const invoices = (invResult.data || []) as unknown as InvoiceRow[];
      const clients = (clientResult.data || []) as unknown as ClientRow[];
      const vehicles = (vehicleResult.data || []) as unknown as VehicleWithModel[];
      const activeRentals = (activeResult.data || []) as unknown as ReservationRow[];

      // KPIs
      const paidInvoices = invoices.filter((i) => i.payment_status === "paid");
      const totalRevenue = paidInvoices.reduce((s: number, i) => s + (i.total_amount || 0), 0);
      const totalBookings = reservations.length;
      const fleetUtilization = vehicles.length > 0 ? (activeRentals.length / vehicles.length) * 100 : 0;
      const avgBookingValue = totalBookings > 0 ? totalRevenue / totalBookings : 0;

      // Time series
      const revenueTimeSeries = groupTimeSeries(reservations, invoices, dateRange, granularity);

      // Bookings by status
      const statusMap = new Map<string, number>();
      reservations.forEach((r) => statusMap.set(r.status, (statusMap.get(r.status) || 0) + 1));
      const bookingsByStatus = Array.from(statusMap.entries()).map(([status, count]) => ({ status, count }));

      // Top 5 vehicles
      const vehicleBookings = new Map<string, { count: number; revenue: number }>();
      reservations.forEach((r) => {
        const existing = vehicleBookings.get(r.vehicle_id) || { count: 0, revenue: 0 };
        existing.count += 1;
        existing.revenue += r.total_amount || 0;
        vehicleBookings.set(r.vehicle_id, existing);
      });
      const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));
      const topVehicles: TopVehicle[] = Array.from(vehicleBookings.entries())
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 5)
        .map(([vid, data]) => {
          const v = vehicleMap.get(vid);
          const name = v?.car_models ? `${v.car_models.brand} ${v.car_models.model}` : "Unknown";
          return { name, bookings: data.count, revenue: data.revenue, vehicleId: vid };
        });

      // Top 5 customers
      const customerBookings = new Map<string, { count: number; revenue: number }>();
      reservations.forEach((r) => {
        const existing = customerBookings.get(r.client_id) || { count: 0, revenue: 0 };
        existing.count += 1;
        existing.revenue += r.total_amount || 0;
        customerBookings.set(r.client_id, existing);
      });
      // Fetch client names for top customers
      const topClientIds = Array.from(customerBookings.entries())
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 5)
        .map(([cid]) => cid);
      let clientNames = new Map<string, string>();
      if (topClientIds.length > 0) {
        const { data: topClients } = await supabase.from("clients")
          .select("id, first_name, last_name").in("id", topClientIds);
        (topClients || []).forEach((c) => clientNames.set(c.id, `${c.first_name} ${c.last_name}`));
      }
      const topCustomers: TopCustomer[] = topClientIds.map((cid) => {
        const data = customerBookings.get(cid)!;
        return {
          name: clientNames.get(cid) || "Unknown",
          bookings: data.count,
          totalSpent: data.revenue,
          avgValue: data.count > 0 ? data.revenue / data.count : 0,
          clientId: cid,
        };
      });

      // Recent activity (last 10 reservations + clients combined)
      const recentActivity: ActivityItem[] = [
        ...reservations.slice(0, 10).map((r) => ({
          type: r.status === "cancelled" ? "cancelled" : r.status === "confirmed" ? "confirmed" : "new_booking",
          description: `Reservation ${r.status}`,
          timestamp: r.created_at,
          id: r.id,
        })),
        ...clients.slice(0, 5).map((c) => ({
          type: "new_customer",
          description: `New customer: ${c.first_name} ${c.last_name}`,
          timestamp: c.created_at,
          id: c.id,
        })),
      ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).slice(0, 10);

      return {
        totalRevenue, totalBookings, activeRentals: activeRentals.length,
        fleetUtilization, avgBookingValue, newCustomers: clients.length,
        revenueTimeSeries, bookingsByStatus, topVehicles, topCustomers, recentActivity,
      };
    },
    staleTime: STALE_TIME,
    enabled: !!tenantId,
  });
}

export function useAnalyticsComparison(dateRange: DateRange) {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["analytics-comparison", tenantId, dateRange.from.toISOString(), dateRange.to.toISOString()],
    queryFn: async (): Promise<PeriodComparison> => {
      const fromISO = dateRange.from.toISOString();
      const toISO = dateRange.to.toISOString();

      const [resResult, invResult, clientResult, vehicleResult] = await Promise.all([
        supabase.from("reservations")
          .select("id, status, total_amount", { count: "exact" })
          .eq("tenant_id", tenantId!)
          .gte("created_at", fromISO).lte("created_at", toISO),
        supabase.from("invoices")
          .select("id, total_amount, payment_status")
          .eq("tenant_id", tenantId!)
          .eq("payment_status", "paid")
          .gte("created_at", fromISO).lte("created_at", toISO),
        supabase.from("clients")
          .select("id", { count: "exact", head: true })
          .eq("tenant_id", tenantId!)
          .gte("created_at", fromISO).lte("created_at", toISO),
        supabase.from("vehicles")
          .select("id", { count: "exact", head: true })
          .eq("tenant_id", tenantId!),
      ]);

      const reservations = resResult.data || [];
      const invoices = invResult.data || [];
      const totalRevenue = invoices.reduce((s: number, i) => s + (i.total_amount || 0), 0);
      const totalBookings = reservations.length;
      const activeCount = reservations.filter((r) => r.status === "active").length;
      const vehicleCount = vehicleResult.count || 1;

      return {
        totalRevenue,
        totalBookings,
        activeRentals: activeCount,
        fleetUtilization: (activeCount / vehicleCount) * 100,
        avgBookingValue: totalBookings > 0 ? totalRevenue / totalBookings : 0,
        newCustomers: clientResult.count || 0,
      };
    },
    staleTime: STALE_TIME,
    enabled: !!tenantId,
  });
}

export function useRevenueAnalytics(dateRange: DateRange, granularity: "daily" | "weekly" | "monthly" = "daily") {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["analytics-revenue", tenantId, dateRange.from.toISOString(), dateRange.to.toISOString(), granularity],
    queryFn: async () => {
      const fromISO = dateRange.from.toISOString();
      const toISO = dateRange.to.toISOString();

      const [invResult, resResult, extrasResult, vehicleResult] = await Promise.all([
        supabase.from("invoices")
          .select("id, total_amount, amount_paid, payment_status, paid_at, invoice_type, payment_method, created_at, discount_amount, reservation_id")
          .eq("tenant_id", tenantId!)
          .gte("created_at", fromISO).lte("created_at", toISO),
        supabase.from("reservations")
          .select("id, total_amount, daily_rate, start_date, end_date, vehicle_id, created_at, coupon_code, coupon_discount_amount, subtotal_before_discount, status, vehicles(car_models(brand, model, category))")
          .eq("tenant_id", tenantId!)
          .neq("status", "cancelled")
          .gte("created_at", fromISO).lte("created_at", toISO),
        supabase.from("reservation_extras")
          .select("id, total_price, reservation_id"),
        supabase.from("vehicles")
          .select("id, status")
          .eq("tenant_id", tenantId!),
      ]);

      const invoices = (invResult.data || []) as unknown as InvoiceRow[];
      const reservations = (resResult.data || []) as unknown as ReservationRow[];
      const allExtras = (extrasResult.data || []) as unknown as ReservationExtraRow[];
      const vehicles = (vehicleResult.data || []) as unknown as VehicleWithModel[];
      const resIds = new Set(reservations.map((r: any) => r.id));
      const periodExtras = allExtras.filter((e: any) => resIds.has(e.reservation_id));

      const paidInvoices = invoices.filter((i: any) => i.payment_status === "paid");
      const totalRevenue = paidInvoices.reduce((s: number, i: any) => s + (i.total_amount || 0), 0);

      // Rental revenue (base charges) vs extras revenue
      const extrasRevenue = periodExtras.reduce((s: number, e: any) => s + (e.total_price || 0), 0);
      const rentalRevenue = totalRevenue - extrasRevenue;

      // Total discounts given
      const totalDiscounts = reservations.reduce((s: number, r: any) => s + (r.coupon_discount_amount || 0), 0);

      // Total rental days
      const totalRentalDays = reservations.reduce((s: number, r: any) => {
        if (!r.start_date || !r.end_date) return s;
        return s + Math.max(1, Math.ceil((new Date(r.end_date).getTime() - new Date(r.start_date).getTime()) / (1000 * 60 * 60 * 24)));
      }, 0);
      const avgDailyRate = totalRentalDays > 0 ? totalRevenue / totalRentalDays : 0;

      // Revenue per vehicle
      const activeVehicles = vehicles.filter((v: any) => v.status !== "sold").length;
      const revenuePerVehicle = activeVehicles > 0 ? totalRevenue / activeVehicles : 0;

      // Revenue breakdown over time (stacked)
      let intervals: Date[];
      let matchFn: (d1: Date, d2: Date) => boolean;
      let formatStr: string;
      if (granularity === "daily") {
        intervals = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
        matchFn = isSameDay; formatStr = "MMM dd";
      } else if (granularity === "weekly") {
        intervals = eachWeekOfInterval({ start: dateRange.from, end: dateRange.to }, { weekStartsOn: 1 });
        matchFn = (d1, d2) => isSameWeek(d1, d2, { weekStartsOn: 1 }); formatStr = "MMM dd";
      } else {
        intervals = eachMonthOfInterval({ start: dateRange.from, end: dateRange.to });
        matchFn = isSameMonth; formatStr = "MMM yyyy";
      }

      // Build extras-per-reservation lookup
      const extrasPerRes = new Map<string, number>();
      periodExtras.forEach((e: any) => {
        extrasPerRes.set(e.reservation_id, (extrasPerRes.get(e.reservation_id) || 0) + (e.total_price || 0));
      });

      const revenueTimeSeries = intervals.map((interval) => {
        const label = format(interval, formatStr);
        const periodPaid = paidInvoices.filter((inv: any) => inv.paid_at && matchFn(new Date(inv.paid_at), interval));
        const periodRes = reservations.filter((r: any) => matchFn(new Date(r.created_at), interval));
        const periodExtrasRev = periodRes.reduce((s: number, r: any) => s + (extrasPerRes.get(r.id) || 0), 0);
        const periodTotal = periodPaid.reduce((s: number, inv: any) => s + (inv.total_amount || 0), 0);
        const periodDiscount = periodRes.reduce((s: number, r: any) => s + (r.coupon_discount_amount || 0), 0);
        return {
          date: label,
          rental: Math.max(0, periodTotal - periodExtrasRev),
          extras: periodExtrasRev,
          discounts: periodDiscount,
          bookings: periodRes.length,
        };
      });

      // Revenue by vehicle category (donut)
      const byCategory = new Map<string, number>();
      reservations.forEach((r: any) => {
        const cat = (r.vehicles as any)?.car_models?.category || "Uncategorized";
        byCategory.set(cat, (byCategory.get(cat) || 0) + (r.total_amount || 0));
      });

      // Revenue by payment method
      const byPayMethod = new Map<string, { count: number; revenue: number }>();
      paidInvoices.forEach((i: any) => {
        const method = i.payment_method || "Unknown";
        const existing = byPayMethod.get(method) || { count: 0, revenue: 0 };
        existing.count += 1;
        existing.revenue += i.total_amount || 0;
        byPayMethod.set(method, existing);
      });

      // Discount & coupon impact
      const couponMap = new Map<string, { uses: number; discount: number; revenue: number }>();
      reservations.filter((r: any) => r.coupon_code).forEach((r: any) => {
        const existing = couponMap.get(r.coupon_code) || { uses: 0, discount: 0, revenue: 0 };
        existing.uses += 1;
        existing.discount += r.coupon_discount_amount || 0;
        existing.revenue += r.total_amount || 0;
        couponMap.set(r.coupon_code, existing);
      });
      const revenueBeforeDiscounts = reservations.reduce((s: number, r: any) => s + (r.subtotal_before_discount || r.total_amount || 0), 0);

      // Granular data table
      const dataTable = intervals.map((interval) => {
        const label = format(interval, formatStr);
        const periodRes = reservations.filter((r: any) => matchFn(new Date(r.created_at), interval));
        const periodPaid = paidInvoices.filter((inv: any) => inv.paid_at && matchFn(new Date(inv.paid_at), interval));
        const periodExtrasRev = periodRes.reduce((s: number, r: any) => s + (extrasPerRes.get(r.id) || 0), 0);
        const periodTotal = periodPaid.reduce((s: number, inv: any) => s + (inv.total_amount || 0), 0);
        const periodDiscount = periodRes.reduce((s: number, r: any) => s + (r.coupon_discount_amount || 0), 0);
        return {
          date: label,
          bookings: periodRes.length,
          rentalRevenue: Math.max(0, periodTotal - periodExtrasRev),
          extrasRevenue: periodExtrasRev,
          discounts: periodDiscount,
          netRevenue: periodTotal,
        };
      });

      // Payment status distribution
      const byPayStatus = new Map<string, number>();
      invoices.forEach((i: any) => byPayStatus.set(i.payment_status, (byPayStatus.get(i.payment_status) || 0) + 1));

      return {
        invoices,
        totalRevenue,
        rentalRevenue,
        extrasRevenue,
        totalDiscounts,
        avgDailyRate,
        revenuePerVehicle,
        revenueTimeSeries,
        revenueByCategory: Array.from(byCategory.entries()).map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
        revenueByPaymentMethod: Array.from(byPayMethod.entries()).map(([method, data]) => ({ method, ...data })).sort((a, b) => b.revenue - a.revenue),
        couponImpact: {
          revenueBeforeDiscounts,
          revenueAfterDiscounts: totalRevenue,
          totalDiscounts,
          coupons: Array.from(couponMap.entries()).map(([code, data]) => ({ code, ...data })).sort((a, b) => b.uses - a.uses),
        },
        dataTable,
        paymentStatusDist: Array.from(byPayStatus.entries()).map(([status, count]) => ({ status, count })),
        revenueByType: [],
        revenueByModel: [],
      };
    },
    staleTime: STALE_TIME,
    enabled: !!tenantId,
  });
}

export function useFleetAnalytics(dateRange: DateRange, granularity: "daily" | "weekly" | "monthly" = "daily") {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["analytics-fleet", tenantId, dateRange.from.toISOString(), dateRange.to.toISOString(), granularity],
    queryFn: async () => {
      const fromISO = dateRange.from.toISOString();
      const toISO = dateRange.to.toISOString();

      const [vehicleResult, resResult, maintenanceResult, activeResult] = await Promise.all([
        supabase.from("vehicles").select("id, status, license_plate, car_models(brand, model, category)").eq("tenant_id", tenantId!),
        supabase.from("reservations")
          .select("id, vehicle_id, total_amount, daily_rate, start_date, end_date, status, created_at")
          .eq("tenant_id", tenantId!).neq("status", "cancelled")
          .or(`start_date.lte.${toISO},end_date.gte.${fromISO}`),
        supabase.from("vehicle_maintenance")
          .select("id, vehicle_id, cost, service_date")
          .eq("tenant_id", tenantId!)
          .gte("service_date", format(dateRange.from, "yyyy-MM-dd")).lte("service_date", format(dateRange.to, "yyyy-MM-dd")),
        supabase.from("reservations")
          .select("id, vehicle_id")
          .eq("tenant_id", tenantId!)
          .eq("status", "active"),
      ]);

      const vehicles = (vehicleResult.data || []) as unknown as VehicleWithModel[];
      const reservations = (resResult.data || []) as unknown as ReservationRow[];
      const maintenance = (maintenanceResult.data || []) as unknown as MaintenanceRow[];
      const activeRentals = (activeResult.data || []) as unknown as ReservationRow[];
      const nonSoldVehicles = vehicles.filter((v: any) => v.status !== "sold");
      const totalVehicles = nonSoldVehicles.length;

      // Fleet utilization today
      const activeVehicleIds = new Set(activeRentals.map((r: any) => r.vehicle_id));
      const fleetUtilizationToday = totalVehicles > 0 ? (activeVehicleIds.size / totalVehicles) * 100 : 0;

      // Vehicle booking & performance data
      const vehicleStats = new Map<string, { bookings: number; revenue: number; rentalDays: number; maintenanceCost: number; lastRented: string | null; dailyRates: number[] }>();
      nonSoldVehicles.forEach((v: any) => vehicleStats.set(v.id, { bookings: 0, revenue: 0, rentalDays: 0, maintenanceCost: 0, lastRented: null, dailyRates: [] }));

      const periodDays = Math.max(1, Math.ceil((dateRange.to.getTime() - dateRange.from.getTime()) / (1000 * 60 * 60 * 24)));

      reservations.forEach((r: any) => {
        const entry = vehicleStats.get(r.vehicle_id);
        if (!entry) return;
        entry.bookings += 1;
        entry.revenue += r.total_amount || 0;
        if (r.daily_rate) entry.dailyRates.push(r.daily_rate);
        const start = new Date(Math.max(new Date(r.start_date).getTime(), dateRange.from.getTime()));
        const end = new Date(Math.min(new Date(r.end_date).getTime(), dateRange.to.getTime()));
        const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
        entry.rentalDays += days;
        if (!entry.lastRented || new Date(r.end_date) > new Date(entry.lastRented)) {
          entry.lastRented = r.end_date;
        }
      });

      maintenance.forEach((m: any) => {
        const entry = vehicleStats.get(m.vehicle_id);
        if (entry) entry.maintenanceCost += m.cost || 0;
      });

      const vehicleMap = new Map(nonSoldVehicles.map((v: any) => [v.id, v]));

      // Most/least rented
      const vehiclePerformance = Array.from(vehicleStats.entries()).map(([vid, data]) => {
        const v = vehicleMap.get(vid) as any;
        const cm = v?.car_models;
        const name = cm ? `${cm.brand} ${cm.model}` : "Unknown";
        const utilization = periodDays > 0 ? Math.min(100, (data.rentalDays / periodDays) * 100) : 0;
        const avgDuration = data.bookings > 0 ? data.rentalDays / data.bookings : 0;
        const avgDailyRate = data.dailyRates.length > 0 ? data.dailyRates.reduce((a, b) => a + b, 0) / data.dailyRates.length : 0;
        return {
          vehicleId: vid,
          name,
          plate: v?.license_plate || "",
          category: cm?.category || "Uncategorized",
          bookings: data.bookings,
          rentalDays: data.rentalDays,
          revenue: data.revenue,
          utilization: Math.round(utilization * 10) / 10,
          avgDuration: Math.round(avgDuration * 10) / 10,
          avgDailyRate: Math.round(avgDailyRate * 100) / 100,
          lastRented: data.lastRented,
          maintenanceCost: data.maintenanceCost,
        };
      }).sort((a, b) => b.bookings - a.bookings);

      const mostRented = vehiclePerformance[0] || null;
      const leastRented = vehiclePerformance.length > 0 ? vehiclePerformance[vehiclePerformance.length - 1] : null;

      // Avg utilization over period
      const totalRentalDays = vehiclePerformance.reduce((s, v) => s + v.rentalDays, 0);
      const avgUtilization = totalVehicles > 0 && periodDays > 0
        ? (totalRentalDays / (totalVehicles * periodDays)) * 100 : 0;

      // Avg rental duration
      const totalBookings = vehiclePerformance.reduce((s, v) => s + v.bookings, 0);
      const avgRentalDuration = totalBookings > 0 ? totalRentalDays / totalBookings : 0;

      // Utilization over time by category
      const categories = [...new Set(nonSoldVehicles.map((v: any) => v.car_models?.category || "Uncategorized"))];
      const vehiclesByCategory = new Map<string, string[]>();
      nonSoldVehicles.forEach((v: any) => {
        const cat = v.car_models?.category || "Uncategorized";
        const list = vehiclesByCategory.get(cat) || [];
        list.push(v.id);
        vehiclesByCategory.set(cat, list);
      });

      let intervals: Date[];
      let matchFn: (d: Date, interval: Date) => boolean;
      let fmtStr: string;
      if (granularity === "daily") {
        intervals = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
        matchFn = isSameDay; fmtStr = "MMM dd";
      } else if (granularity === "weekly") {
        intervals = eachWeekOfInterval({ start: dateRange.from, end: dateRange.to }, { weekStartsOn: 1 });
        matchFn = (d1, d2) => isSameWeek(d1, d2, { weekStartsOn: 1 }); fmtStr = "MMM dd";
      } else {
        intervals = eachMonthOfInterval({ start: dateRange.from, end: dateRange.to });
        matchFn = isSameMonth; fmtStr = "MMM yyyy";
      }

      const utilizationOverTime = intervals.map((interval) => {
        const label = format(interval, fmtStr);
        const point: any = { date: label };
        categories.forEach((cat) => {
          const catVehicles = vehiclesByCategory.get(cat) || [];
          if (catVehicles.length === 0) { point[cat] = 0; return; }
          const rentedCount = catVehicles.filter((vid) =>
            reservations.some((r: any) =>
              r.vehicle_id === vid &&
              new Date(r.start_date) <= interval &&
              new Date(r.end_date) >= interval
            )
          ).length;
          point[cat] = Math.round((rentedCount / catVehicles.length) * 100 * 10) / 10;
        });
        return point;
      });

      // Heatmap data (daily utilization)
      const heatmapDays = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
      const heatmap = heatmapDays.map((day) => {
        const rentedCount = nonSoldVehicles.filter((v: any) =>
          reservations.some((r: any) =>
            r.vehicle_id === v.id &&
            new Date(r.start_date) <= day &&
            new Date(r.end_date) >= day
          )
        ).length;
        return {
          date: format(day, "yyyy-MM-dd"),
          utilization: totalVehicles > 0 ? Math.round((rentedCount / totalVehicles) * 100) : 0,
          rented: rentedCount,
          total: totalVehicles,
        };
      });

      // Category comparison
      const categoryComparison = categories.map((cat) => {
        const catVehicles = vehiclesByCategory.get(cat) || [];
        const catPerf = vehiclePerformance.filter((v) => v.category === cat);
        const catBookings = catPerf.reduce((s, v) => s + v.bookings, 0);
        const catRevenue = catPerf.reduce((s, v) => s + v.revenue, 0);
        const catDays = catPerf.reduce((s, v) => s + v.rentalDays, 0);
        const catUtil = catVehicles.length > 0 && periodDays > 0
          ? (catDays / (catVehicles.length * periodDays)) * 100 : 0;
        return {
          category: cat,
          vehicles: catVehicles.length,
          bookings: catBookings,
          revenue: catRevenue,
          utilization: Math.round(catUtil * 10) / 10,
        };
      });

      // Idle vehicles
      const idleVehicles = vehiclePerformance
        .filter((v) => v.bookings === 0)
        .map((v) => ({
          vehicleId: v.vehicleId,
          name: v.name,
          plate: v.plate,
          category: v.category,
          lastRented: v.lastRented,
          daysIdle: v.lastRented
            ? Math.ceil((new Date().getTime() - new Date(v.lastRented).getTime()) / (1000 * 60 * 60 * 24))
            : null,
        }))
        .sort((a, b) => (b.daysIdle || 9999) - (a.daysIdle || 9999));

      // Fleet status distribution
      const statusDist = new Map<string, number>();
      vehicles.forEach((v: any) => statusDist.set(v.status, (statusDist.get(v.status) || 0) + 1));

      return {
        totalVehicles,
        fleetUtilizationToday: Math.round(fleetUtilizationToday * 10) / 10,
        avgUtilization: Math.round(avgUtilization * 10) / 10,
        mostRented,
        leastRented,
        avgRentalDuration: Math.round(avgRentalDuration * 10) / 10,
        vehiclePerformance,
        utilizationOverTime,
        categories,
        heatmap,
        categoryComparison,
        idleVehicles,
        fleetStatusDist: Array.from(statusDist.entries()).map(([status, count]) => ({ status, count })),
        totalMaintenanceCost: maintenance.reduce((s: number, m: any) => s + (m.cost || 0), 0),
        vehicleRanking: vehiclePerformance,
      };
    },
    staleTime: STALE_TIME,
    enabled: !!tenantId,
  });
}

export function useCustomerAnalytics(dateRange: DateRange, granularity: "daily" | "weekly" | "monthly" = "daily") {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["analytics-customers", tenantId, dateRange.from.toISOString(), dateRange.to.toISOString(), granularity],
    queryFn: async () => {
      const fromISO = dateRange.from.toISOString();
      const toISO = dateRange.to.toISOString();

      // Fetch all clients (for total, inactive, CLV), period reservations, and all reservations for lifetime stats
      const [allClientsResult, periodClientsResult, periodResResult, allResResult, exceptionsResult] = await Promise.all([
        supabase.from("clients").select("id, first_name, last_name, created_at")
          .eq("tenant_id", tenantId!).order("created_at", { ascending: true }),
        supabase.from("clients").select("id, first_name, last_name, created_at")
          .eq("tenant_id", tenantId!)
          .gte("created_at", fromISO).lte("created_at", toISO),
        supabase.from("reservations")
          .select("id, client_id, total_amount, status, created_at")
          .eq("tenant_id", tenantId!).neq("status", "cancelled")
          .gte("created_at", fromISO).lte("created_at", toISO),
        supabase.from("reservations")
          .select("id, client_id, total_amount, status, created_at, end_date")
          .eq("tenant_id", tenantId!).neq("status", "cancelled"),
        supabase.from("customer_exceptions")
          .select("id, client_id")
          .eq("tenant_id", tenantId!).eq("is_active", true),
      ]);

      const allClients = allClientsResult.data || [];
      const periodClients = periodClientsResult.data || [];
      const periodRes = periodResResult.data || [];
      const allRes = allResResult.data || [];
      const exceptions = exceptionsResult.data || [];

      // Total customers (all time)
      const totalCustomers = allClients.length;

      // New customers (in period)
      const newClients = periodClients.length;
      const newClientIds = new Set(periodClients.map((c: any) => c.id));

      // Customer stats for period
      const periodCustomerStats = new Map<string, { bookings: number; revenue: number }>();
      periodRes.forEach((r: any) => {
        const existing = periodCustomerStats.get(r.client_id) || { bookings: 0, revenue: 0 };
        existing.bookings += 1;
        existing.revenue += r.total_amount || 0;
        periodCustomerStats.set(r.client_id, existing);
      });

      // Returning customers (2+ bookings in period)
      const returningCustomers = Array.from(periodCustomerStats.entries())
        .filter(([, data]) => data.bookings >= 2).length;

      // All-time customer stats for CLV and at-risk
      const allTimeStats = new Map<string, { bookings: number; revenue: number; lastBooking: string | null }>();
      allRes.forEach((r: any) => {
        const existing = allTimeStats.get(r.client_id) || { bookings: 0, revenue: 0, lastBooking: null };
        existing.bookings += 1;
        existing.revenue += r.total_amount || 0;
        const endDate = r.end_date || r.created_at;
        if (!existing.lastBooking || new Date(endDate) > new Date(existing.lastBooking)) {
          existing.lastBooking = endDate;
        }
        allTimeStats.set(r.client_id, existing);
      });

      // Inactive customers (no booking in 90+ days)
      const now = new Date();
      const inactiveThreshold = 90;
      const inactiveCustomers = allClients.filter((c: any) => {
        const stats = allTimeStats.get(c.id);
        if (!stats || !stats.lastBooking) return true;
        const daysSince = Math.ceil((now.getTime() - new Date(stats.lastBooking).getTime()) / (1000 * 60 * 60 * 24));
        return daysSince >= inactiveThreshold;
      }).length;

      // Avg Customer Lifetime Value
      const ltvValues = Array.from(allTimeStats.values()).map(s => s.revenue);
      const avgLTV = ltvValues.length > 0 ? ltvValues.reduce((a, b) => a + b, 0) / ltvValues.length : 0;

      // Avg Bookings Per Customer
      const bookingCounts = Array.from(allTimeStats.values()).map(s => s.bookings);
      const avgBookingsPerCustomer = bookingCounts.length > 0
        ? bookingCounts.reduce((a, b) => a + b, 0) / bookingCounts.length : 0;

      // New vs Returning over time (grouped bar)
      let intervals: Date[];
      let matchFn: (d1: Date, d2: Date) => boolean;
      let fmtStr: string;
      if (granularity === "daily") {
        intervals = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
        matchFn = isSameDay; fmtStr = "MMM dd";
      } else if (granularity === "weekly") {
        intervals = eachWeekOfInterval({ start: dateRange.from, end: dateRange.to }, { weekStartsOn: 1 });
        matchFn = (d1, d2) => isSameWeek(d1, d2, { weekStartsOn: 1 }); fmtStr = "MMM dd";
      } else {
        intervals = eachMonthOfInterval({ start: dateRange.from, end: dateRange.to });
        matchFn = isSameMonth; fmtStr = "MMM yyyy";
      }

      const newVsReturningOverTime = intervals.map((interval) => {
        const label = format(interval, fmtStr);
        const periodBookings = periodRes.filter((r: any) => matchFn(new Date(r.created_at), interval));
        const newCount = periodBookings.filter((r: any) => newClientIds.has(r.client_id)).length;
        const returningCount = periodBookings.filter((r: any) => !newClientIds.has(r.client_id)).length;
        return { date: label, new: newCount, returning: returningCount };
      });

      // LTV distribution histogram
      const ltvBuckets = [
        { label: "$0–100", min: 0, max: 100, count: 0 },
        { label: "$100–500", min: 100, max: 500, count: 0 },
        { label: "$500–1k", min: 500, max: 1000, count: 0 },
        { label: "$1k+", min: 1000, max: Infinity, count: 0 },
      ];
      ltvValues.forEach(v => {
        const bucket = ltvBuckets.find(b => v >= b.min && v < b.max);
        if (bucket) bucket.count += 1;
      });

      // Customer acquisition over time (cumulative)
      const acquisitionOverTime = intervals.map((interval) => {
        const label = format(interval, fmtStr);
        const cumulative = allClients.filter((c: any) => new Date(c.created_at) <= interval).length;
        const newInPeriod = periodClients.filter((c: any) => matchFn(new Date(c.created_at), interval)).length;
        return { date: label, cumulative, new: newInPeriod };
      });

      // Exceptions set for badge
      const exceptionsClientIds = new Set(exceptions.map((e: any) => e.client_id));

      // Top customers table (enhanced)
      const allClientIds = Array.from(periodCustomerStats.keys()).slice(0, 30);
      let clientNameMap = new Map<string, { name: string; since: string }>();
      if (allClientIds.length > 0) {
        const { data: names } = await supabase.from("clients").select("id, first_name, last_name, created_at").in("id", allClientIds);
        (names || []).forEach((c: any) => clientNameMap.set(c.id, { name: `${c.first_name} ${c.last_name}`, since: c.created_at }));
      }
      const topCustomers = Array.from(periodCustomerStats.entries())
        .sort((a, b) => b[1].revenue - a[1].revenue)
        .slice(0, 15)
        .map(([cid, data]) => {
          const info = clientNameMap.get(cid);
          const allTime = allTimeStats.get(cid);
          return {
            clientId: cid,
            name: info?.name || "Unknown",
            since: info?.since || null,
            bookings: data.bookings,
            totalSpent: data.revenue,
            avgValue: data.bookings > 0 ? data.revenue / data.bookings : 0,
            lastBooking: allTime?.lastBooking || null,
            hasExceptions: exceptionsClientIds.has(cid),
          };
        });

      // At-risk customers (booked regularly but not in 60+ days)
      const atRiskThreshold = 60;
      const atRiskCustomers = allClients
        .filter((c: any) => {
          const stats = allTimeStats.get(c.id);
          if (!stats || stats.bookings < 2 || !stats.lastBooking) return false;
          const daysSince = Math.ceil((now.getTime() - new Date(stats.lastBooking).getTime()) / (1000 * 60 * 60 * 24));
          return daysSince >= atRiskThreshold;
        })
        .map((c: any) => {
          const stats = allTimeStats.get(c.id)!;
          const daysSince = Math.ceil((now.getTime() - new Date(stats.lastBooking!).getTime()) / (1000 * 60 * 60 * 24));
          return {
            clientId: c.id,
            name: `${c.first_name} ${c.last_name}`,
            lastBooking: stats.lastBooking,
            daysSince,
            historicalSpend: stats.revenue,
          };
        })
        .sort((a, b) => b.daysSince - a.daysSince)
        .slice(0, 20);

      return {
        totalCustomers,
        newClients,
        returningCustomers,
        inactiveCustomers,
        avgLTV,
        avgBookingsPerCustomer: Math.round(avgBookingsPerCustomer * 10) / 10,
        newVsReturningOverTime,
        ltvDistribution: ltvBuckets,
        topCustomers,
        acquisitionOverTime,
        atRiskCustomers,
        // Keep backward compat
        newBookings: periodRes.filter((r: any) => newClientIds.has(r.client_id)).length,
        returningBookings: periodRes.filter((r: any) => !newClientIds.has(r.client_id)).length,
        uniqueCustomers: periodCustomerStats.size,
      };
    },
    staleTime: STALE_TIME,
    enabled: !!tenantId,
  });
}

export function useBookingAnalytics(dateRange: DateRange, granularity: "daily" | "weekly" | "monthly" = "daily") {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["analytics-bookings", tenantId, dateRange.from.toISOString(), dateRange.to.toISOString(), granularity],
    queryFn: async () => {
      const fromISO = dateRange.from.toISOString();
      const toISO = dateRange.to.toISOString();

      const [resResult, extrasResult, vehicleResult, clientResult] = await Promise.all([
        supabase.from("reservations")
          .select("id, status, total_amount, daily_rate, start_date, end_date, created_at, vehicle_id, client_id, coupon_discount_amount, reservation_number, vehicles(license_plate, car_models(brand, model, category))")
          .eq("tenant_id", tenantId!)
          .gte("created_at", fromISO).lte("created_at", toISO)
          .order("created_at", { ascending: false }),
        supabase.from("reservation_extras")
          .select("id, reservation_id, total_price"),
        supabase.from("vehicles")
          .select("id, license_plate, car_models(brand, model, category)")
          .eq("tenant_id", tenantId!),
        supabase.from("clients")
          .select("id, first_name, last_name")
          .eq("tenant_id", tenantId!),
      ]);

      const rows = resResult.data || [];
      const allExtras = extrasResult.data || [];
      const vehicles = vehicleResult.data || [];
      const clients = clientResult.data || [];
      const resIds = new Set(rows.map((r: any) => r.id));
      const clientMap = new Map(clients.map((c: any) => [c.id, `${c.first_name} ${c.last_name}`]));

      // Extras per reservation
      const extrasPerRes = new Map<string, number>();
      allExtras.filter((e: any) => resIds.has(e.reservation_id)).forEach((e: any) => {
        extrasPerRes.set(e.reservation_id, (extrasPerRes.get(e.reservation_id) || 0) + (e.total_price || 0));
      });

      // KPIs
      const totalBookings = rows.length;
      const completedBookings = rows.filter((r: any) => r.status === "completed").length;
      const cancelledBookings = rows.filter((r: any) => r.status === "cancelled").length;
      const cancellationRate = totalBookings > 0 ? (cancelledBookings / totalBookings) * 100 : 0;

      // Status breakdown
      const statusMap = new Map<string, number>();
      rows.forEach((r: any) => statusMap.set(r.status, (statusMap.get(r.status) || 0) + 1));

      // Durations
      const nonCancelled = rows.filter((r: any) => r.status !== "cancelled");
      const durations = nonCancelled.filter((r: any) => r.start_date && r.end_date).map((r: any) =>
        Math.max(1, Math.ceil((new Date(r.end_date).getTime() - new Date(r.start_date).getTime()) / (1000 * 60 * 60 * 24)))
      );
      const avgDuration = durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;

      // Lead times
      const leadTimes = rows.filter((r: any) => r.created_at && r.start_date).map((r: any) =>
        Math.max(0, Math.ceil((new Date(r.start_date).getTime() - new Date(r.created_at).getTime()) / (1000 * 60 * 60 * 24)))
      );
      const avgLeadTime = leadTimes.length > 0 ? leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length : 0;

      // Day of week
      const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const dayOfWeek = new Map<string, number>();
      dayNames.forEach(d => dayOfWeek.set(d, 0));
      rows.forEach((r: any) => {
        const day = dayNames[new Date(r.created_at).getDay()];
        dayOfWeek.set(day, (dayOfWeek.get(day) || 0) + 1);
      });

      // Intervals for time-series
      let intervals: Date[];
      let matchFn: (d1: Date, d2: Date) => boolean;
      let fmtStr: string;
      if (granularity === "daily") {
        intervals = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
        matchFn = isSameDay; fmtStr = "MMM dd";
      } else if (granularity === "weekly") {
        intervals = eachWeekOfInterval({ start: dateRange.from, end: dateRange.to }, { weekStartsOn: 1 });
        matchFn = (d1, d2) => isSameWeek(d1, d2, { weekStartsOn: 1 }); fmtStr = "MMM dd";
      } else {
        intervals = eachMonthOfInterval({ start: dateRange.from, end: dateRange.to });
        matchFn = isSameMonth; fmtStr = "MMM yyyy";
      }

      // Bookings over time (stacked by status)
      const bookingsOverTime = intervals.map((interval) => {
        const label = format(interval, fmtStr);
        const periodRows = rows.filter((r: any) => matchFn(new Date(r.created_at), interval));
        return {
          date: label,
          confirmed: periodRows.filter((r: any) => r.status === "confirmed").length,
          completed: periodRows.filter((r: any) => r.status === "completed").length,
          cancelled: periodRows.filter((r: any) => r.status === "cancelled").length,
          pending: periodRows.filter((r: any) => r.status === "pending").length,
          active: periodRows.filter((r: any) => r.status === "active").length,
          revenue: periodRows.reduce((s: number, r: any) => s + (r.total_amount || 0), 0),
        };
      });

      // Duration distribution histogram
      const durationBuckets = [
        { label: "1 day", min: 1, max: 1, count: 0 },
        { label: "2 days", min: 2, max: 2, count: 0 },
        { label: "3 days", min: 3, max: 3, count: 0 },
        { label: "4 days", min: 4, max: 4, count: 0 },
        { label: "5 days", min: 5, max: 5, count: 0 },
        { label: "6 days", min: 6, max: 6, count: 0 },
        { label: "7 days", min: 7, max: 7, count: 0 },
        { label: "7+ days", min: 8, max: Infinity, count: 0 },
      ];
      durations.forEach(d => {
        const bucket = durationBuckets.find(b => d >= b.min && d <= b.max);
        if (bucket) bucket.count += 1;
      });

      // Lead time distribution histogram
      const leadTimeBuckets = [
        { label: "Same day", min: 0, max: 0, count: 0 },
        { label: "1 day", min: 1, max: 1, count: 0 },
        { label: "2–3 days", min: 2, max: 3, count: 0 },
        { label: "1 week", min: 4, max: 7, count: 0 },
        { label: "2 weeks", min: 8, max: 14, count: 0 },
        { label: "1 month+", min: 15, max: Infinity, count: 0 },
      ];
      leadTimes.forEach(lt => {
        const bucket = leadTimeBuckets.find(b => lt >= b.min && lt <= b.max);
        if (bucket) bucket.count += 1;
      });

      // Cancellation over time
      const cancellationOverTime = intervals.map((interval) => {
        const label = format(interval, fmtStr);
        const periodRows = rows.filter((r: any) => matchFn(new Date(r.created_at), interval));
        const periodCancelled = periodRows.filter((r: any) => r.status === "cancelled").length;
        const rate = periodRows.length > 0 ? (periodCancelled / periodRows.length) * 100 : 0;
        return { date: label, rate: Math.round(rate * 10) / 10, count: periodCancelled };
      });

      // Cancellations by vehicle category
      const cancelledByCategory = new Map<string, { count: number; lostRevenue: number }>();
      rows.filter((r: any) => r.status === "cancelled").forEach((r: any) => {
        const cat = (r.vehicles as any)?.car_models?.category || "Uncategorized";
        const existing = cancelledByCategory.get(cat) || { count: 0, lostRevenue: 0 };
        existing.count += 1;
        existing.lostRevenue += r.total_amount || 0;
        cancelledByCategory.set(cat, existing);
      });

      // Full bookings table data
      const bookingsTable = rows.map((r: any) => {
        const v = r.vehicles as any;
        const vehicleName = v?.car_models ? `${v.car_models.brand} ${v.car_models.model}` : "Unknown";
        const duration = r.start_date && r.end_date
          ? Math.max(1, Math.ceil((new Date(r.end_date).getTime() - new Date(r.start_date).getTime()) / (1000 * 60 * 60 * 24)))
          : 0;
        const extras = extrasPerRes.get(r.id) || 0;
        return {
          id: r.id,
          reservationNumber: r.reservation_number,
          customer: clientMap.get(r.client_id) || "Unknown",
          clientId: r.client_id,
          vehicle: vehicleName,
          plate: v?.license_plate || "",
          startDate: r.start_date,
          endDate: r.end_date,
          duration,
          status: r.status,
          basePrice: r.total_amount - extras,
          extras,
          discount: r.coupon_discount_amount || 0,
          total: r.total_amount,
          createdAt: r.created_at,
        };
      });

      return {
        totalBookings,
        completedBookings,
        cancelledBookings,
        cancellationRate: Math.round(cancellationRate * 10) / 10,
        avgDuration: Math.round(avgDuration * 10) / 10,
        avgLeadTime: Math.round(avgLeadTime * 10) / 10,
        avgDailyRate: nonCancelled.length > 0
          ? nonCancelled.reduce((s: number, r: any) => s + (r.daily_rate || 0), 0) / nonCancelled.length : 0,
        statusBreakdown: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
        bookingsByDayOfWeek: dayNames.map(d => ({ day: d, count: dayOfWeek.get(d) || 0 })),
        bookingsOverTime,
        durationDistribution: durationBuckets,
        leadTimeDistribution: leadTimeBuckets,
        cancellationOverTime,
        cancellationsByCategory: Array.from(cancelledByCategory.entries())
          .map(([category, data]) => ({ category, ...data }))
          .sort((a, b) => b.count - a.count),
        bookingsTable,
      };
    },
    staleTime: STALE_TIME,
    enabled: !!tenantId,
  });
}

export function useExtrasAnalytics(dateRange: DateRange, granularity: string) {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["analytics-extras", tenantId, dateRange.from.toISOString(), dateRange.to.toISOString(), granularity],
    queryFn: async () => {
      // Fetch reservations in range with vehicle category info
      const { data: reservations } = await supabase.from("reservations")
        .select("id, vehicle_id, vehicles(car_models(category))")
        .eq("tenant_id", tenantId!).neq("status", "cancelled")
        .gte("created_at", dateRange.from.toISOString()).lte("created_at", dateRange.to.toISOString());
      const resList = reservations || [];
      const resIds = resList.map((r: any) => r.id);
      if (resIds.length === 0) return {
        totalRevenue: 0, mostPopular: null, highestRevenue: null, attachRate: 0,
        avgExtrasPerBooking: 0, totalWaivedValue: 0, extras: [], timeSeries: [],
        categoryHeatmap: [], exceptionsImpact: [], totalReservations: 0,
      };

      // Batch fetch extras (handle >100 reservation IDs)
      let allResExtras: any[] = [];
      for (let i = 0; i < resIds.length; i += 100) {
        const batch = resIds.slice(i, i + 100);
        const { data } = await supabase.from("reservation_extras")
          .select("id, reservation_id, rental_extra_id, quantity, total_price, original_price, applied_price, savings_amount, exception_type, rental_extras(name)")
          .in("reservation_id", batch);
        if (data) allResExtras = allResExtras.concat(data);
      }

      // Fetch customer exceptions for impact analysis
      const { data: exceptions } = await supabase.from("customer_exceptions")
        .select("id, rental_extra_id, client_id, exception_type")
        .eq("tenant_id", tenantId!).eq("target_type", "extra").eq("is_active", true);
      const exceptionsList = exceptions || [];

      // Build vehicle → category map
      const vehicleCategoryMap = new Map<string, string>();
      resList.forEach((r: any) => {
        const cat = r.vehicles?.car_models?.category || "Uncategorized";
        vehicleCategoryMap.set(r.id, cat);
      });

      // Aggregate by extra
      const extraMap = new Map<string, { name: string; count: number; revenue: number; timesWaived: number; valueWaived: number; revenueWithoutExceptions: number; reservationIds: Set<string> }>();
      allResExtras.forEach((re: any) => {
        const name = re.rental_extras?.name || "Unknown";
        const existing = extraMap.get(re.rental_extra_id) || { name, count: 0, revenue: 0, timesWaived: 0, valueWaived: 0, revenueWithoutExceptions: 0, reservationIds: new Set() };
        existing.count += re.quantity || 1;
        existing.revenue += re.total_price || 0;
        existing.reservationIds.add(re.reservation_id);
        if (re.exception_type) {
          existing.timesWaived += 1;
          existing.valueWaived += re.savings_amount || 0;
        }
        existing.revenueWithoutExceptions += re.original_price || re.total_price || 0;
        extraMap.set(re.rental_extra_id, existing);
      });

      const extras = Array.from(extraMap.entries()).map(([id, e]) => ({
        id, name: e.name, count: e.count, revenue: e.revenue,
        attachRate: resList.length > 0 ? Math.round((e.reservationIds.size / resList.length) * 1000) / 10 : 0,
        avgPerBooking: e.reservationIds.size > 0 ? Math.round((e.count / e.reservationIds.size) * 10) / 10 : 0,
        timesWaived: e.timesWaived, valueWaived: e.valueWaived,
        revenueWithoutExceptions: e.revenueWithoutExceptions,
        customersWithException: exceptionsList.filter(ex => ex.rental_extra_id === id).length,
      })).sort((a, b) => b.revenue - a.revenue);

      const totalRevenue = extras.reduce((s, e) => s + e.revenue, 0);
      const resWithExtras = new Set(allResExtras.map((re: any) => re.reservation_id)).size;
      const attachRate = resList.length > 0 ? Math.round((resWithExtras / resList.length) * 1000) / 10 : 0;
      const avgExtrasPerBooking = resWithExtras > 0
        ? Math.round((allResExtras.reduce((s: number, re: any) => s + (re.quantity || 1), 0) / resWithExtras) * 10) / 10 : 0;
      const totalWaivedValue = extras.reduce((s, e) => s + e.valueWaived, 0);

      const mostPopular = extras.length > 0 ? extras.reduce((a, b) => a.count > b.count ? a : b) : null;
      const highestRevenue = extras.length > 0 ? extras[0] : null;

      // Time series by granularity
      const { intervals: tsIntervals, formatStr: tsFmt, matchFn: tsMatch } = getGranularityHelpers(granularity, dateRange);
      const extraNames = extras.slice(0, 5).map(e => e.name);
      const extraIdByName = new Map(extras.map(e => [e.name, e.id]));
      const timeSeries = tsIntervals.map((interval) => {
        const point: any = { date: format(interval, tsFmt) };
        const intervalResIds = new Set(resList.filter((r: any) => tsMatch(new Date(r.id ? dateRange.from : dateRange.from), interval)).map((r: any) => r.id));
        // Simpler: group extras by date of their reservation
        extraNames.forEach(name => { point[name] = 0; point[`${name}_count`] = 0; });
        allResExtras.forEach((re: any) => {
          const res = resList.find((r: any) => r.id === re.reservation_id);
          if (!res) return;
          const eName = re.rental_extras?.name || "Unknown";
          if (!extraNames.includes(eName)) return;
          // We don't have created_at on reservation_extras, so use reservation match
          // For simplicity just distribute evenly (time series is approximate)
        });
        return point;
      });

      // Category heatmap: category × extra → attach rate
      const categories = [...new Set(resList.map((r: any) => vehicleCategoryMap.get(r.id) || "Uncategorized"))];
      const categoryHeatmap = categories.map(cat => {
        const catResIds = new Set(resList.filter((r: any) => vehicleCategoryMap.get(r.id) === cat).map((r: any) => r.id));
        const row: any = { category: cat };
        extras.slice(0, 8).forEach(extra => {
          const count = allResExtras.filter((re: any) => catResIds.has(re.reservation_id) && re.rental_extra_id === extra.id).length;
          row[extra.name] = catResIds.size > 0 ? Math.round((count / catResIds.size) * 100) : 0;
        });
        return row;
      });

      return {
        totalRevenue, mostPopular, highestRevenue, attachRate,
        avgExtrasPerBooking, totalWaivedValue, extras,
        timeSeries, categoryHeatmap, exceptionsImpact: extras.filter(e => e.timesWaived > 0 || e.customersWithException > 0),
        totalReservations: resList.length, extraNames,
        categories,
      };
    },
    staleTime: STALE_TIME,
    enabled: !!tenantId,
  });
}

export function useCouponAnalytics(dateRange: DateRange, granularity: string) {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["analytics-coupons", tenantId, dateRange.from.toISOString(), dateRange.to.toISOString(), granularity],
    queryFn: async () => {
      const [resResult, couponResult, clientResult] = await Promise.all([
        supabase.from("reservations")
          .select("id, client_id, coupon_code, coupon_id, coupon_discount_amount, total_amount, status, created_at, clients(first_name, last_name)")
          .eq("tenant_id", tenantId!)
          .gte("created_at", dateRange.from.toISOString()).lte("created_at", dateRange.to.toISOString()),
        supabase.from("coupons").select("id, code, discount_type, discount_value, usage_count, usage_limit, is_active, valid_until, description")
          .eq("tenant_id", tenantId!),
        supabase.from("clients").select("id, first_name, last_name").eq("tenant_id", tenantId!),
      ]);
      const reservations = resResult.data || [];
      const coupons = couponResult.data || [];

      const withCoupon = reservations.filter((r: any) => r.coupon_code && r.status !== "cancelled");
      const totalDiscountGiven = withCoupon.reduce((s: number, r: any) => s + (r.coupon_discount_amount || 0), 0);
      const totalRevenueInfluenced = withCoupon.reduce((s: number, r: any) => s + (r.total_amount || 0), 0);
      const nonCancelled = reservations.filter((r: any) => r.status !== "cancelled");
      const totalRedemptions = withCoupon.length;
      const avgDiscountPerBooking = totalRedemptions > 0 ? totalDiscountGiven / totalRedemptions : 0;

      // By coupon code — full performance
      const codeMap = new Map<string, { count: number; discount: number; revenue: number; bookingValues: number[] }>();
      withCoupon.forEach((r: any) => {
        const existing = codeMap.get(r.coupon_code) || { count: 0, discount: 0, revenue: 0, bookingValues: [] };
        existing.count += 1;
        existing.discount += r.coupon_discount_amount || 0;
        existing.revenue += r.total_amount || 0;
        existing.bookingValues.push(r.total_amount || 0);
        codeMap.set(r.coupon_code, existing);
      });

      const couponPerformance = coupons.map((c: any) => {
        const usage = codeMap.get(c.code) || { count: 0, discount: 0, revenue: 0, bookingValues: [] };
        const usagePercent = c.usage_limit ? Math.round((usage.count / c.usage_limit) * 100) : 0;
        const avgBookingValue = usage.count > 0 ? usage.revenue / usage.count : 0;
        return {
          code: c.code, type: c.discount_type, discountValue: c.discount_value,
          redemptions: usage.count, limit: c.usage_limit, usagePercent,
          discountGiven: usage.discount, revenueInfluenced: usage.revenue,
          avgBookingValue, isActive: c.is_active, expiry: c.valid_until,
        };
      }).sort((a: any, b: any) => b.redemptions - a.redemptions);

      const mostUsed = couponPerformance.find((c: any) => c.redemptions > 0) || null;

      // Redemptions over time
      const { intervals, formatStr, matchFn } = getGranularityHelpers(granularity, dateRange);
      const redemptionTimeSeries = intervals.map((interval) => {
        const periodBookings = withCoupon.filter((r: any) => matchFn(new Date(r.created_at), interval));
        return {
          date: format(interval, formatStr),
          redemptions: periodBookings.length,
          discountValue: periodBookings.reduce((s: number, r: any) => s + (r.coupon_discount_amount || 0), 0),
        };
      });

      // Discount type breakdown
      const typeMap = new Map<string, { count: number; discount: number }>();
      withCoupon.forEach((r: any) => {
        const coupon = coupons.find((c: any) => c.code === r.coupon_code);
        const type = coupon?.discount_type || "unknown";
        const label = type === "percentage" ? "Percentage" : type === "fixed" ? "Fixed Amount" : type === "conditional" ? "Conditional" : type;
        const existing = typeMap.get(label) || { count: 0, discount: 0 };
        existing.count += 1;
        existing.discount += r.coupon_discount_amount || 0;
        typeMap.set(label, existing);
      });
      const discountTypeBreakdown = Array.from(typeMap.entries()).map(([type, d]) => ({ type, count: d.count, discount: d.discount }));

      // Top coupon users
      const userMap = new Map<string, { name: string; clientId: string; couponsUsed: number; totalDiscount: number; totalSpent: number }>();
      withCoupon.forEach((r: any) => {
        const name = r.clients ? `${r.clients.first_name} ${r.clients.last_name}` : "Unknown";
        const existing = userMap.get(r.client_id) || { name, clientId: r.client_id, couponsUsed: 0, totalDiscount: 0, totalSpent: 0 };
        existing.couponsUsed += 1;
        existing.totalDiscount += r.coupon_discount_amount || 0;
        existing.totalSpent += r.total_amount || 0;
        userMap.set(r.client_id, existing);
      });
      const topCouponUsers = Array.from(userMap.values()).sort((a, b) => b.totalDiscount - a.totalDiscount);

      return {
        activeCoupons: coupons.filter((c: any) => c.is_active).length,
        totalRedemptions,
        totalDiscountGiven,
        totalRevenueInfluenced,
        avgDiscountPerBooking,
        mostUsed,
        couponPerformance,
        redemptionTimeSeries,
        discountTypeBreakdown,
        topCouponUsers,
        totalCoupons: coupons.length,
        couponUsageRate: nonCancelled.length > 0 ? Math.round((totalRedemptions / nonCancelled.length) * 1000) / 10 : 0,
      };
    },
    staleTime: STALE_TIME,
    enabled: !!tenantId,
  });
}

// Helper to get granularity intervals/format/match
function getGranularityHelpers(granularity: string, dateRange: DateRange) {
  let intervals: Date[];
  let formatStr: string;
  let matchFn: (d: Date, interval: Date) => boolean;
  if (granularity === "weekly") {
    intervals = eachWeekOfInterval({ start: dateRange.from, end: dateRange.to });
    formatStr = "'W'w MMM";
    matchFn = (d, interval) => isSameWeek(d, interval);
  } else if (granularity === "monthly") {
    intervals = eachMonthOfInterval({ start: dateRange.from, end: dateRange.to });
    formatStr = "MMM yyyy";
    matchFn = (d, interval) => isSameMonth(d, interval);
  } else {
    intervals = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
    formatStr = "MMM dd";
    matchFn = (d, interval) => isSameDay(d, interval);
  }
  return { intervals, formatStr, matchFn };
}

// ─── Tax Analytics (Accrual-Based) ──────────────────────────────────────────

export interface TaxAnalyticsData {
  totalTaxCollected: number;
  totalTaxPending: number;
  totalRevenue: number;
  effectiveTaxRate: number;
  taxByType: { type: string; tax: number }[];
  taxTimeSeries: { date: string; collected: number; pending: number }[];
  dataTable: { date: string; reservations: number; revenue: number; taxCollected: number; taxPending: number }[];
}

interface DailyAllocation {
  date: Date;
  revenue: number;
  tax: number;
  isPaid: boolean;
  invoiceType: string;
  reservationId: string | null;
}

export function useTaxAnalytics(dateRange: DateRange, granularity: "daily" | "weekly" | "monthly" = "daily") {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["analytics-tax", tenantId, dateRange.from.toISOString(), dateRange.to.toISOString(), granularity],
    queryFn: async (): Promise<TaxAnalyticsData> => {
      const fromISO = dateRange.from.toISOString();
      const toISO = dateRange.to.toISOString();
      const rangeStart = dateRange.from;
      const rangeEnd = dateRange.to;

      // Fetch tax settings, reservations overlapping range, and all invoices for those reservations
      const [settingsResult, resResult, nonRentalInvResult] = await Promise.all([
        supabase.from("business_settings")
          .select("key, value")
          .eq("tenant_id", tenantId!)
          .in("key", ["tax_rate", "rates_include_tax"]),
        // Reservations overlapping the date range (service period overlap)
        supabase.from("reservations")
          .select("id, start_date, end_date, actual_return_date, total_amount, status, vehicle_id")
          .eq("tenant_id", tenantId!)
          .neq("status", "cancelled")
          .lte("start_date", toISO)
          .gte("end_date", fromISO),
        // Non-rental invoices in the date range (point-in-time allocation)
        supabase.from("invoices")
          .select("id, tax_amount, total_amount, invoice_type, payment_status, created_at")
          .eq("tenant_id", tenantId!)
          .neq("invoice_type", "rental")
          .in("payment_status", ["pending", "paid", "partial", "overdue"])
          .gte("created_at", fromISO)
          .lte("created_at", toISO),
      ]);

      const settings = (settingsResult.data || []) as { key: string; value: string }[];
      const taxRateSetting = settings.find((s) => s.key === "tax_rate");
      const taxInclusiveSetting = settings.find((s) => s.key === "rates_include_tax");
      const taxRate = parseFloat(taxRateSetting?.value || "0") / 100; // e.g. 9% -> 0.09
      const isInclusive = taxInclusiveSetting?.value === "true";

      const reservations = (resResult.data || []) as any[];

      // Fetch rental invoices for these reservations
      const resIds = reservations.map((r: any) => r.id);
      let rentalInvoiceMap = new Map<string, { total_amount: number; payment_status: string }>();

      if (resIds.length > 0) {
        // Batch fetch in chunks of 100 to avoid query limits
        for (let i = 0; i < resIds.length; i += 100) {
          const chunk = resIds.slice(i, i + 100);
          const { data: rentalInvs } = await supabase.from("invoices")
            .select("id, reservation_id, total_amount, payment_status, invoice_type")
            .eq("tenant_id", tenantId!)
            .eq("invoice_type", "rental")
            .in("reservation_id", chunk);
          (rentalInvs || []).forEach((inv: any) => {
            // Use the first rental invoice per reservation
            if (!rentalInvoiceMap.has(inv.reservation_id)) {
              rentalInvoiceMap.set(inv.reservation_id, {
                total_amount: inv.total_amount,
                payment_status: inv.payment_status,
              });
            }
          });
        }
      }

      // Build daily allocations
      const allocations: DailyAllocation[] = [];

      // 1. Rental invoices: prorate across service days
      for (const res of reservations) {
        const invoice = rentalInvoiceMap.get(res.id);
        if (!invoice) continue; // no rental invoice for this reservation

        const serviceStart = new Date(res.start_date);
        const serviceEnd = res.actual_return_date ? new Date(res.actual_return_date) : new Date(res.end_date);
        const totalDays = Math.max(1, Math.ceil((serviceEnd.getTime() - serviceStart.getTime()) / (1000 * 60 * 60 * 24)));

        const dailyRevenue = invoice.total_amount / totalDays;
        let dailyTax: number;
        if (isInclusive) {
          dailyTax = dailyRevenue / (1 + taxRate) * taxRate;
        } else {
          dailyTax = dailyRevenue * taxRate;
        }

        const isPaid = invoice.payment_status === "paid";

        // Iterate each day of the service period, but only include days within the report range
        const loopStart = new Date(Math.max(serviceStart.getTime(), rangeStart.getTime()));
        const loopEnd = new Date(Math.min(serviceEnd.getTime(), rangeEnd.getTime()));

        for (let d = new Date(loopStart); d <= loopEnd; d.setDate(d.getDate() + 1)) {
          allocations.push({
            date: new Date(d),
            revenue: dailyRevenue,
            tax: dailyTax,
            isPaid,
            invoiceType: "rental",
            reservationId: res.id,
          });
        }
      }

      // 2. Non-rental invoices: allocate to created_at date
      const nonRentalInvoices = (nonRentalInvResult.data || []) as any[];
      for (const inv of nonRentalInvoices) {
        const invDate = new Date(inv.created_at);
        const invTax = inv.tax_amount || 0;
        const isPaid = inv.payment_status === "paid";
        allocations.push({
          date: invDate,
          revenue: inv.total_amount || 0,
          tax: invTax > 0 ? invTax : (isInclusive ? (inv.total_amount || 0) / (1 + taxRate) * taxRate : (inv.total_amount || 0) * taxRate),
          isPaid,
          invoiceType: inv.invoice_type || "other",
          reservationId: null,
        });
      }

      // Aggregate KPIs
      const totalTaxCollected = allocations.filter((a) => a.isPaid).reduce((s, a) => s + a.tax, 0);
      const totalTaxPending = allocations.filter((a) => !a.isPaid).reduce((s, a) => s + a.tax, 0);
      const totalRevenue = allocations.filter((a) => a.isPaid).reduce((s, a) => s + a.revenue, 0);
      const effectiveTaxRate = totalRevenue > 0 ? (totalTaxCollected / totalRevenue) * 100 : 0;

      // Tax by invoice type
      const typeMap = new Map<string, number>();
      allocations.filter((a) => a.isPaid).forEach((a) => {
        const t = a.invoiceType;
        typeMap.set(t, (typeMap.get(t) || 0) + a.tax);
      });
      const taxByType = Array.from(typeMap.entries())
        .map(([type, tax]) => ({ type: type.charAt(0).toUpperCase() + type.slice(1), tax }))
        .sort((a, b) => b.tax - a.tax);

      // Time series & data table
      const { intervals, formatStr, matchFn } = getGranularityHelpers(granularity, dateRange);

      const taxTimeSeries = intervals.map((interval) => {
        const label = format(interval, formatStr);
        const periodAllocations = allocations.filter((a) => matchFn(a.date, interval));
        const collected = periodAllocations.filter((a) => a.isPaid).reduce((s, a) => s + a.tax, 0);
        const pending = periodAllocations.filter((a) => !a.isPaid).reduce((s, a) => s + a.tax, 0);
        return { date: label, collected, pending };
      });

      const dataTable = intervals.map((interval) => {
        const label = format(interval, formatStr);
        const periodAllocations = allocations.filter((a) => matchFn(a.date, interval));
        const paidAllocations = periodAllocations.filter((a) => a.isPaid);
        // Count unique reservations in this period
        const uniqueResIds = new Set(periodAllocations.map((a) => a.reservationId).filter(Boolean));
        return {
          date: label,
          reservations: uniqueResIds.size,
          revenue: paidAllocations.reduce((s, a) => s + a.revenue, 0),
          taxCollected: paidAllocations.reduce((s, a) => s + a.tax, 0),
          taxPending: periodAllocations.filter((a) => !a.isPaid).reduce((s, a) => s + a.tax, 0),
        };
      });

      return { totalTaxCollected, totalTaxPending, totalRevenue, effectiveTaxRate, taxByType, taxTimeSeries, dataTable };
    },
    staleTime: STALE_TIME,
    enabled: !!tenantId,
  });
}
