import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  DollarSign, CalendarCheck, Activity, Gauge, TrendingUp, UserPlus,
  CalendarPlus, CheckCircle, XCircle, UserRoundPlus, Clock,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAnalyticsContext } from "@/contexts/AnalyticsContext";
import { useAnalyticsOverview, useAnalyticsComparison } from "@/hooks/use-analytics";
import { useCurrency } from "@/hooks/use-currency";
import { useAdminBasePath } from "@/hooks/use-base-path";
import { generateCsvString, downloadCsv } from "@/lib/export/csv-utils";
import { format } from "date-fns";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar,
} from "recharts";

const STATUS_COLORS: Record<string, string> = {
  confirmed: "hsl(var(--chart-1))",
  completed: "hsl(var(--chart-2))",
  pending: "hsl(var(--chart-3))",
  active: "hsl(var(--chart-4))",
  cancelled: "hsl(var(--chart-5))",
};

const ACTIVITY_ICONS: Record<string, React.ElementType> = {
  new_booking: CalendarPlus,
  confirmed: CheckCircle,
  cancelled: XCircle,
  new_customer: UserRoundPlus,
};

function pctChange(current: number, previous: number): { value: number; positive: boolean } | null {
  if (previous === 0 && current === 0) return null;
  if (previous === 0) return { value: 100, positive: true };
  const pct = ((current - previous) / previous) * 100;
  return { value: Math.abs(Math.round(pct * 10) / 10), positive: pct >= 0 };
}

export function OverviewTab() {
  const { dateRange, effectiveGranularity, compareEnabled, previousRange, setExportFn } = useAnalyticsContext();
  const { data, isLoading } = useAnalyticsOverview(dateRange, effectiveGranularity);
  const { data: prevData } = useAnalyticsComparison(previousRange);
  const { format: fmtCurrency } = useCurrency();
  const basePath = useAdminBasePath();
  const navigate = useNavigate();

  // Register export function
  useEffect(() => {
    if (!data) { setExportFn(null); return; }
    setExportFn(() => {
      const headers = ["Metric", "Value"];
      const rows = [
        ["Total Revenue", String(data.totalRevenue)],
        ["Total Bookings", String(data.totalBookings)],
        ["Active Rentals", String(data.activeRentals)],
        ["Fleet Utilization %", String(data.fleetUtilization.toFixed(1))],
        ["Avg Booking Value", String(data.avgBookingValue.toFixed(2))],
        ["New Customers", String(data.newCustomers)],
      ];
      downloadCsv(generateCsvString(headers, rows), `overview-${format(dateRange.from, "yyyy-MM-dd")}.csv`);
    });
    return () => setExportFn(null);
  }, [data, dateRange]);

  if (isLoading) return <OverviewSkeleton />;
  if (!data) return <EmptyState />;

  const hasData = data.totalBookings > 0 || data.newCustomers > 0;
  if (!hasData) return <EmptyState isNewAccount />;

  const kpis = [
    { label: "Total Revenue", value: fmtCurrency(data.totalRevenue), icon: DollarSign, prev: prevData?.totalRevenue },
    { label: "Total Bookings", value: data.totalBookings.toLocaleString(), icon: CalendarCheck, prev: prevData?.totalBookings },
    { label: "Active Rentals", value: data.activeRentals.toLocaleString(), icon: Activity, prev: prevData?.activeRentals },
    { label: "Fleet Utilization", value: `${data.fleetUtilization.toFixed(1)}%`, icon: Gauge, prev: prevData?.fleetUtilization },
    { label: "Avg Booking Value", value: fmtCurrency(data.avgBookingValue), icon: TrendingUp, prev: prevData?.avgBookingValue },
    { label: "New Customers", value: data.newCustomers.toLocaleString(), icon: UserPlus, prev: prevData?.newCustomers },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          const change = compareEnabled && prevData ? pctChange(
            typeof kpi.prev === "number" ? parseFloat(String(data[kpiKeyMap(kpi.label)])) : 0,
            kpi.prev ?? 0
          ) : null;
          return (
            <Card key={kpi.label} className="group">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-medium text-muted-foreground">{kpi.label}</p>
                  <div className="rounded-lg bg-accent/10 p-1.5">
                    <Icon className="h-4 w-4 text-accent" />
                  </div>
                </div>
                <p className="text-xl font-bold tracking-tight">{kpi.value}</p>
                {change && (
                  <p className={`text-xs font-medium mt-1 ${change.positive ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}>
                    {change.positive ? "↑" : "↓"} {change.value}%
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Revenue Over Time */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Revenue Over Time</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.revenueTimeSeries}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} className="text-muted-foreground" />
                  <YAxis tick={{ fontSize: 11 }} className="text-muted-foreground" />
                  <Tooltip
                    contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                    formatter={(value: number, name: string) => [
                      name === "revenue" ? fmtCurrency(value) : value, name === "revenue" ? "Revenue" : "Bookings"
                    ]}
                  />
                  <Legend />
                  <Line type="monotone" dataKey="revenue" stroke="hsl(var(--chart-1))" strokeWidth={2} dot={false} animationDuration={400} />
                  <Line type="monotone" dataKey="bookings" stroke="hsl(var(--chart-3))" strokeWidth={2} dot={false} animationDuration={400} yAxisId={0} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Bookings by Status */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Bookings by Status</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72 flex flex-col items-center justify-center">
              {data.bookingsByStatus.length === 0 ? (
                <p className="text-sm text-muted-foreground">No bookings in this period</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.bookingsByStatus}
                      cx="50%" cy="50%"
                      innerRadius={55} outerRadius={85}
                      dataKey="count" nameKey="status"
                      animationDuration={400}
                      label={({ status, count }) => `${status} (${count})`}
                      labelLine={false}
                    >
                      {data.bookingsByStatus.map((entry) => (
                        <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || "hsl(var(--muted))"} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number) => [value, "Bookings"]} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top 5 Vehicles */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Top 5 Vehicles</CardTitle>
          </CardHeader>
          <CardContent>
            {data.topVehicles.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No vehicle data</p>
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.topVehicles} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={120} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                      formatter={(value: number, name: string) => [name === "revenue" ? fmtCurrency(value) : value, name === "revenue" ? "Revenue" : "Bookings"]}
                    />
                    <Bar dataKey="bookings" fill="hsl(var(--chart-1))" radius={[0, 4, 4, 0]} animationDuration={400} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Top 5 Customers */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Top 5 Customers</CardTitle>
          </CardHeader>
          <CardContent>
            {data.topCustomers.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No customer data</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="text-left py-2 font-medium">Customer</th>
                      <th className="text-right py-2 font-medium">Bookings</th>
                      <th className="text-right py-2 font-medium">Total Spent</th>
                      <th className="text-right py-2 font-medium">Avg Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.topCustomers.map((c) => (
                      <tr
                        key={c.clientId}
                        className="border-b last:border-0 hover:bg-muted/50 cursor-pointer transition-colors"
                        onClick={() => navigate(`${basePath}/clients`)}
                      >
                        <td className="py-2 font-medium">{c.name}</td>
                        <td className="py-2 text-right">{c.bookings}</td>
                        <td className="py-2 text-right">{fmtCurrency(c.totalSpent)}</td>
                        <td className="py-2 text-right">{fmtCurrency(c.avgValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Recent Activity</CardTitle>
        </CardHeader>
        <CardContent>
          {data.recentActivity.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">No recent activity</p>
          ) : (
            <div className="space-y-3">
              {data.recentActivity.map((activity, i) => {
                const Icon = ACTIVITY_ICONS[activity.type] || Clock;
                return (
                  <div key={`${activity.id}-${i}`} className="flex items-center gap-3 text-sm">
                    <div className="rounded-full bg-muted p-1.5 shrink-0">
                      <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                    <span className="flex-1 truncate">{activity.description}</span>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {format(new Date(activity.timestamp), "MMM dd, HH:mm")}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function kpiKeyMap(label: string): keyof import("@/hooks/use-analytics").OverviewData {
  const map: Record<string, string> = {
    "Total Revenue": "totalRevenue",
    "Total Bookings": "totalBookings",
    "Active Rentals": "activeRentals",
    "Fleet Utilization": "fleetUtilization",
    "Avg Booking Value": "avgBookingValue",
    "New Customers": "newCustomers",
  };
  return (map[label] || "totalRevenue") as any;
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Skeleton className="h-80 rounded-xl lg:col-span-2" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}

function EmptyState({ isNewAccount = false }: { isNewAccount?: boolean }) {
  const basePath = useAdminBasePath();
  const navigate = useNavigate();
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
      <div className="rounded-full bg-muted p-4">
        <TrendingUp className="h-8 w-8 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-semibold">
        {isNewAccount ? "Your analytics will appear once you start taking bookings." : "No data for this period."}
      </h3>
      <p className="text-sm text-muted-foreground max-w-md">
        {isNewAccount
          ? "Create your first reservation to see revenue, fleet utilization, and customer insights here."
          : "Try expanding the date range to see more data."}
      </p>
      {isNewAccount && (
        <button
          onClick={() => navigate(`${basePath}/reservations`)}
          className="text-sm font-medium text-primary hover:underline"
        >
          Create first booking →
        </button>
      )}
    </div>
  );
}
