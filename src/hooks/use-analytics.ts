import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { DateRange } from "@/contexts/AnalyticsContext";
import { format, eachDayOfInterval, eachWeekOfInterval, eachMonthOfInterval, startOfWeek, startOfMonth, isSameDay, isSameWeek, isSameMonth } from "date-fns";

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
  reservations: any[], invoices: any[],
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
      .filter((inv: any) => inv.payment_status === "paid" && inv.paid_at && matchFn(new Date(inv.paid_at), interval))
      .reduce((sum: number, inv: any) => sum + (inv.total_amount || 0), 0);
    const periodBookings = reservations
      .filter((r: any) => matchFn(new Date(r.created_at), interval))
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

      const reservations = resResult.data || [];
      const invoices = invResult.data || [];
      const clients = clientResult.data || [];
      const vehicles = vehicleResult.data || [];
      const activeRentals = activeResult.data || [];

      // KPIs
      const paidInvoices = invoices.filter((i: any) => i.payment_status === "paid");
      const totalRevenue = paidInvoices.reduce((s: number, i: any) => s + (i.total_amount || 0), 0);
      const totalBookings = reservations.length;
      const fleetUtilization = vehicles.length > 0 ? (activeRentals.length / vehicles.length) * 100 : 0;
      const avgBookingValue = totalBookings > 0 ? totalRevenue / totalBookings : 0;

      // Time series
      const revenueTimeSeries = groupTimeSeries(reservations, invoices, dateRange, granularity);

      // Bookings by status
      const statusMap = new Map<string, number>();
      reservations.forEach((r: any) => statusMap.set(r.status, (statusMap.get(r.status) || 0) + 1));
      const bookingsByStatus = Array.from(statusMap.entries()).map(([status, count]) => ({ status, count }));

      // Top 5 vehicles
      const vehicleBookings = new Map<string, { count: number; revenue: number }>();
      reservations.forEach((r: any) => {
        const existing = vehicleBookings.get(r.vehicle_id) || { count: 0, revenue: 0 };
        existing.count += 1;
        existing.revenue += r.total_amount || 0;
        vehicleBookings.set(r.vehicle_id, existing);
      });
      const vehicleMap = new Map(vehicles.map((v: any) => [v.id, v]));
      const topVehicles: TopVehicle[] = Array.from(vehicleBookings.entries())
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 5)
        .map(([vid, data]) => {
          const v = vehicleMap.get(vid) as any;
          const name = v?.car_models ? `${v.car_models.brand} ${v.car_models.model}` : "Unknown";
          return { name, bookings: data.count, revenue: data.revenue, vehicleId: vid };
        });

      // Top 5 customers
      const customerBookings = new Map<string, { count: number; revenue: number }>();
      reservations.forEach((r: any) => {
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
        (topClients || []).forEach((c: any) => clientNames.set(c.id, `${c.first_name} ${c.last_name}`));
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
        ...reservations.slice(0, 10).map((r: any) => ({
          type: r.status === "cancelled" ? "cancelled" : r.status === "confirmed" ? "confirmed" : "new_booking",
          description: `Reservation ${r.status}`,
          timestamp: r.created_at,
          id: r.id,
        })),
        ...clients.slice(0, 5).map((c: any) => ({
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
      const totalRevenue = invoices.reduce((s: number, i: any) => s + (i.total_amount || 0), 0);
      const totalBookings = reservations.length;
      const activeCount = reservations.filter((r: any) => r.status === "active").length;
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

      const invoices = invResult.data || [];
      const reservations = resResult.data || [];
      const allExtras = extrasResult.data || [];
      const vehicles = vehicleResult.data || [];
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

      const vehicles = vehicleResult.data || [];
      const reservations = resResult.data || [];
      const maintenance = maintenanceResult.data || [];
      const activeRentals = activeResult.data || [];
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

export function useCustomerAnalytics(dateRange: DateRange) {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["analytics-customers", tenantId, dateRange.from.toISOString(), dateRange.to.toISOString()],
    queryFn: async () => {
      const [clientResult, resResult] = await Promise.all([
        supabase.from("clients").select("id, first_name, last_name, created_at")
          .eq("tenant_id", tenantId!)
          .gte("created_at", dateRange.from.toISOString()).lte("created_at", dateRange.to.toISOString())
          .order("created_at", { ascending: false }),
        supabase.from("reservations")
          .select("id, client_id, total_amount, status, created_at")
          .eq("tenant_id", tenantId!).neq("status", "cancelled")
          .gte("created_at", dateRange.from.toISOString()).lte("created_at", dateRange.to.toISOString()),
      ]);
      const clients = clientResult.data || [];
      const reservations = resResult.data || [];

      // Customer booking aggregation
      const customerStats = new Map<string, { bookings: number; revenue: number }>();
      reservations.forEach((r: any) => {
        const existing = customerStats.get(r.client_id) || { bookings: 0, revenue: 0 };
        existing.bookings += 1;
        existing.revenue += r.total_amount || 0;
        customerStats.set(r.client_id, existing);
      });

      // New vs returning: clients created in period vs before
      const newClientIds = new Set(clients.map((c: any) => c.id));
      const returningBookings = reservations.filter((r: any) => !newClientIds.has(r.client_id)).length;
      const newBookings = reservations.filter((r: any) => newClientIds.has(r.client_id)).length;

      // Top customers
      const allClientIds = Array.from(customerStats.keys()).slice(0, 20);
      let clientNameMap = new Map<string, string>();
      if (allClientIds.length > 0) {
        const { data: names } = await supabase.from("clients").select("id, first_name, last_name").in("id", allClientIds);
        (names || []).forEach((c: any) => clientNameMap.set(c.id, `${c.first_name} ${c.last_name}`));
      }
      const topCustomers = Array.from(customerStats.entries())
        .sort((a, b) => b[1].revenue - a[1].revenue)
        .slice(0, 10)
        .map(([cid, data]) => ({
          clientId: cid,
          name: clientNameMap.get(cid) || "Unknown",
          bookings: data.bookings,
          totalSpent: data.revenue,
          avgValue: data.bookings > 0 ? data.revenue / data.bookings : 0,
        }));

      return {
        newClients: clients.length,
        newBookings,
        returningBookings,
        topCustomers,
        uniqueCustomers: customerStats.size,
      };
    },
    staleTime: STALE_TIME,
    enabled: !!tenantId,
  });
}

export function useBookingAnalytics(dateRange: DateRange) {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["analytics-bookings", tenantId, dateRange.from.toISOString(), dateRange.to.toISOString()],
    queryFn: async () => {
      const { data: reservations } = await supabase.from("reservations")
        .select("id, status, total_amount, daily_rate, start_date, end_date, created_at")
        .eq("tenant_id", tenantId!)
        .gte("created_at", dateRange.from.toISOString()).lte("created_at", dateRange.to.toISOString());
      const rows = reservations || [];

      // Status breakdown
      const statusMap = new Map<string, number>();
      rows.forEach((r: any) => statusMap.set(r.status, (statusMap.get(r.status) || 0) + 1));

      // Avg duration
      const durations = rows.filter((r: any) => r.start_date && r.end_date).map((r: any) => {
        const days = Math.max(1, Math.ceil((new Date(r.end_date).getTime() - new Date(r.start_date).getTime()) / (1000 * 60 * 60 * 24)));
        return days;
      });
      const avgDuration = durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;

      // Lead time (days between created_at and start_date)
      const leadTimes = rows.filter((r: any) => r.created_at && r.start_date).map((r: any) => {
        const days = Math.max(0, Math.ceil((new Date(r.start_date).getTime() - new Date(r.created_at).getTime()) / (1000 * 60 * 60 * 24)));
        return days;
      });
      const avgLeadTime = leadTimes.length > 0 ? leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length : 0;

      // Cancellation rate
      const cancelled = rows.filter((r: any) => r.status === "cancelled").length;
      const cancellationRate = rows.length > 0 ? (cancelled / rows.length) * 100 : 0;

      // By day of week
      const dayOfWeek = new Map<string, number>();
      const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      dayNames.forEach(d => dayOfWeek.set(d, 0));
      rows.forEach((r: any) => {
        const day = dayNames[new Date(r.created_at).getDay()];
        dayOfWeek.set(day, (dayOfWeek.get(day) || 0) + 1);
      });

      return {
        totalBookings: rows.length,
        statusBreakdown: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
        avgDuration: Math.round(avgDuration * 10) / 10,
        avgLeadTime: Math.round(avgLeadTime * 10) / 10,
        cancellationRate: Math.round(cancellationRate * 10) / 10,
        avgDailyRate: rows.length > 0 ? rows.reduce((s: number, r: any) => s + (r.daily_rate || 0), 0) / rows.length : 0,
        bookingsByDayOfWeek: dayNames.map(d => ({ day: d, count: dayOfWeek.get(d) || 0 })),
      };
    },
    staleTime: STALE_TIME,
    enabled: !!tenantId,
  });
}

export function useExtrasAnalytics(dateRange: DateRange) {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["analytics-extras", tenantId, dateRange.from.toISOString(), dateRange.to.toISOString()],
    queryFn: async () => {
      // Get reservation IDs in range
      const { data: reservations } = await supabase.from("reservations")
        .select("id").eq("tenant_id", tenantId!).neq("status", "cancelled")
        .gte("created_at", dateRange.from.toISOString()).lte("created_at", dateRange.to.toISOString());
      const resIds = (reservations || []).map((r: any) => r.id);
      if (resIds.length === 0) return { extras: [], totalRevenue: 0, attachRate: 0, totalReservations: 0 };

      const { data: resExtras } = await supabase.from("reservation_extras")
        .select("id, rental_extra_id, quantity, total_price, rental_extras(name)")
        .in("reservation_id", resIds);
      const rows = resExtras || [];

      // Aggregate by extra
      const extraMap = new Map<string, { name: string; count: number; revenue: number }>();
      rows.forEach((re: any) => {
        const name = re.rental_extras?.name || "Unknown";
        const existing = extraMap.get(re.rental_extra_id) || { name, count: 0, revenue: 0 };
        existing.count += re.quantity || 1;
        existing.revenue += re.total_price || 0;
        extraMap.set(re.rental_extra_id, existing);
      });

      const extras = Array.from(extraMap.values()).sort((a, b) => b.revenue - a.revenue);
      const totalRevenue = extras.reduce((s, e) => s + e.revenue, 0);

      // Attach rate: unique reservations with extras / total reservations
      const resWithExtras = new Set(rows.map((re: any) => re.reservation_id)).size;
      const attachRate = resIds.length > 0 ? (resWithExtras / resIds.length) * 100 : 0;

      return { extras, totalRevenue, attachRate: Math.round(attachRate * 10) / 10, totalReservations: resIds.length };
    },
    staleTime: STALE_TIME,
    enabled: !!tenantId,
  });
}

export function useCouponAnalytics(dateRange: DateRange) {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["analytics-coupons", tenantId, dateRange.from.toISOString(), dateRange.to.toISOString()],
    queryFn: async () => {
      const [resResult, couponResult] = await Promise.all([
        supabase.from("reservations")
          .select("id, coupon_code, coupon_id, coupon_discount_amount, total_amount, status, created_at")
          .eq("tenant_id", tenantId!)
          .gte("created_at", dateRange.from.toISOString()).lte("created_at", dateRange.to.toISOString()),
        supabase.from("coupons").select("id, code, discount_type, discount_value, usage_count, is_active")
          .eq("tenant_id", tenantId!),
      ]);
      const reservations = resResult.data || [];
      const coupons = couponResult.data || [];

      const withCoupon = reservations.filter((r: any) => r.coupon_code);
      const totalDiscountGiven = withCoupon.reduce((s: number, r: any) => s + (r.coupon_discount_amount || 0), 0);
      const couponUsageRate = reservations.length > 0 ? (withCoupon.length / reservations.length) * 100 : 0;

      // By coupon code
      const codeMap = new Map<string, { count: number; discount: number }>();
      withCoupon.forEach((r: any) => {
        const existing = codeMap.get(r.coupon_code) || { count: 0, discount: 0 };
        existing.count += 1;
        existing.discount += r.coupon_discount_amount || 0;
        codeMap.set(r.coupon_code, existing);
      });
      const topCoupons = Array.from(codeMap.entries())
        .map(([code, data]) => ({ code, ...data }))
        .sort((a, b) => b.count - a.count);

      return {
        totalCoupons: coupons.length,
        activeCoupons: coupons.filter((c: any) => c.is_active).length,
        totalDiscountGiven,
        couponUsageRate: Math.round(couponUsageRate * 10) / 10,
        reservationsWithCoupon: withCoupon.length,
        topCoupons,
      };
    },
    staleTime: STALE_TIME,
    enabled: !!tenantId,
  });
}
