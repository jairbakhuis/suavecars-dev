import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useAnalyticsContext } from "@/contexts/AnalyticsContext";
import { useBookingAnalytics } from "@/hooks/use-analytics";
import { useCurrency } from "@/hooks/use-currency";
import { generateCsvString, downloadCsv } from "@/lib/export/csv-utils";
import { format } from "date-fns";
import { CalendarCheck, CheckCircle, XCircle, Clock, Timer, BarChart3 } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, LineChart, Line,
} from "recharts";

const STATUS_COLORS: Record<string, string> = {
  confirmed: "hsl(var(--chart-1))",
  completed: "hsl(var(--chart-2))",
  pending: "hsl(var(--chart-3))",
  active: "hsl(var(--chart-4))",
  cancelled: "hsl(var(--chart-5))",
};

export function BookingsTab() {
  const { dateRange, effectiveGranularity, setExportFn } = useAnalyticsContext();
  const { data, isLoading } = useBookingAnalytics(dateRange, effectiveGranularity);
  const { format: fmtCurrency } = useCurrency();
  const [showRevenue, setShowRevenue] = useState(false);
  const [tablePage, setTablePage] = useState(0);
  const [sortField, setSortField] = useState<string>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const PAGE_SIZE = 25;

  useEffect(() => {
    if (!data) { setExportFn(null); return; }
    setExportFn(() => {
      const headers = ["Booking ID", "Customer", "Vehicle", "Start", "End", "Duration", "Status", "Base Price", "Extras", "Discount", "Total"];
      const rows = data.bookingsTable.map((b) => [
        b.reservationNumber, b.customer, b.vehicle,
        b.startDate ? format(new Date(b.startDate), "yyyy-MM-dd") : "",
        b.endDate ? format(new Date(b.endDate), "yyyy-MM-dd") : "",
        String(b.duration), b.status,
        String(b.basePrice.toFixed(2)), String(b.extras.toFixed(2)),
        String(b.discount.toFixed(2)), String(b.total.toFixed(2)),
      ]);
      downloadCsv(generateCsvString(headers, rows), `bookings-${format(dateRange.from, "yyyy-MM-dd")}.csv`);
    });
    return () => setExportFn(null);
  }, [data, dateRange]);

  useEffect(() => { setTablePage(0); }, [statusFilter, sortField, sortDir]);

  if (isLoading) return <div className="space-y-6">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>;
  if (!data) return <p className="text-center text-muted-foreground py-20">No data for this period. Try expanding the date range.</p>;

  // Table sorting & filtering
  let tableRows = [...data.bookingsTable];
  if (statusFilter !== "all") tableRows = tableRows.filter(r => r.status === statusFilter);
  tableRows.sort((a: any, b: any) => {
    const av = a[sortField]; const bv = b[sortField];
    if (typeof av === "number" && typeof bv === "number") return sortDir === "asc" ? av - bv : bv - av;
    return sortDir === "asc" ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
  });
  const totalFiltered = tableRows.length;
  const totalPages = Math.ceil(totalFiltered / PAGE_SIZE);
  const pagedRows = tableRows.slice(tablePage * PAGE_SIZE, (tablePage + 1) * PAGE_SIZE);

  const handleSort = (field: string) => {
    if (sortField === field) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortField(field); setSortDir("desc"); }
  };
  const sortIcon = (field: string) => sortField === field ? (sortDir === "asc" ? " ↑" : " ↓") : "";

  return (
    <div className="space-y-6 animate-fade-in">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { icon: CalendarCheck, label: "Total Bookings", value: data.totalBookings.toLocaleString(), color: "text-accent" },
          { icon: CheckCircle, label: "Completed", value: data.completedBookings.toLocaleString(), color: "text-accent" },
          { icon: XCircle, label: `Cancelled (${data.cancellationRate}%)`, value: data.cancelledBookings.toLocaleString(), color: "text-destructive" },
          { icon: Clock, label: "Avg Duration", value: `${data.avgDuration} days`, color: "text-accent" },
          { icon: Timer, label: "Avg Lead Time", value: `${data.avgLeadTime} days`, color: "text-accent" },
          { icon: BarChart3, label: "Avg Daily Rate", value: fmtCurrency(data.avgDailyRate), color: "text-accent" },
        ].map((kpi, i) => (
          <Card key={i}><CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1">
              <kpi.icon className={`h-4 w-4 ${kpi.color}`} />
              <p className="text-xs text-muted-foreground">{kpi.label}</p>
            </div>
            <p className="text-xl font-bold">{kpi.value}</p>
          </CardContent></Card>
        ))}
      </div>

      {/* Bookings Over Time */}
      <Card>
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-base">Bookings Over Time</CardTitle>
          <button onClick={() => setShowRevenue(!showRevenue)} className="text-xs px-2 py-1 rounded border border-border hover:bg-muted transition-colors">
            {showRevenue ? "Show Count" : "Show Revenue"}
          </button>
        </CardHeader>
        <CardContent>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.bookingsOverTime}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                <Legend />
                {showRevenue ? (
                  <Bar dataKey="revenue" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} animationDuration={400} name="Revenue" />
                ) : (
                  <>
                    <Bar dataKey="confirmed" stackId="status" fill={STATUS_COLORS.confirmed} animationDuration={400} name="Confirmed" />
                    <Bar dataKey="completed" stackId="status" fill={STATUS_COLORS.completed} animationDuration={400} name="Completed" />
                    <Bar dataKey="cancelled" stackId="status" fill={STATUS_COLORS.cancelled} animationDuration={400} name="Cancelled" />
                    <Bar dataKey="pending" stackId="status" fill={STATUS_COLORS.pending} animationDuration={400} name="Pending" />
                    <Bar dataKey="active" stackId="status" fill={STATUS_COLORS.active} animationDuration={400} name="Active" radius={[4, 4, 0, 0]} />
                  </>
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status Breakdown Donut */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Status Breakdown</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.statusBreakdown} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="count" nameKey="status" animationDuration={400}
                    label={({ status, count }) => `${status} (${count})`} labelLine={false}>
                    {data.statusBreakdown.map((e) => <Cell key={e.status} fill={STATUS_COLORS[e.status] || "hsl(var(--muted))"} />)}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Bookings by Day of Week */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Bookings by Day of Week</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.bookingsByDayOfWeek}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="count" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} animationDuration={400} name="Bookings" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Duration Distribution */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Booking Duration Distribution</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.durationDistribution}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="count" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} animationDuration={400} name="Bookings" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Lead Time Distribution */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Lead Time Distribution</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.leadTimeDistribution}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="count" fill="hsl(var(--chart-4))" radius={[4, 4, 0, 0]} animationDuration={400} name="Bookings" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Cancellation Analysis */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Cancellation Analysis</CardTitle></CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Rate over time */}
            <div>
              <p className="text-sm font-medium text-muted-foreground mb-2">Cancellation Rate Over Time</p>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.cancellationOverTime}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} unit="%" />
                    <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                    <Line type="monotone" dataKey="rate" stroke="hsl(var(--chart-5))" strokeWidth={2} dot={false} animationDuration={400} name="Cancel Rate %" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
            {/* By category */}
            <div>
              <p className="text-sm font-medium text-muted-foreground mb-2">Cancellations by Category</p>
              {data.cancellationsByCategory.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">No cancellations in this period.</p>
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.cancellationsByCategory} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="category" tick={{ fontSize: 11 }} width={100} />
                      <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                        formatter={(value: any, name: string) => name === "lostRevenue" ? fmtCurrency(value) : value} />
                      <Legend />
                      <Bar dataKey="count" fill="hsl(var(--chart-5))" radius={[0, 4, 4, 0]} animationDuration={400} name="Cancellations" />
                      <Bar dataKey="lostRevenue" fill="hsl(var(--destructive))" radius={[0, 4, 4, 0]} animationDuration={400} name="Lost Revenue" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Full Bookings Table */}
      <Card>
        <CardHeader className="pb-2 flex flex-row items-center justify-between flex-wrap gap-2">
          <CardTitle className="text-base">All Bookings</CardTitle>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs px-2 py-1 rounded border border-border bg-background">
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-muted-foreground">
                {[
                  { key: "reservationNumber", label: "Booking ID" },
                  { key: "customer", label: "Customer" },
                  { key: "vehicle", label: "Vehicle" },
                  { key: "startDate", label: "Start" },
                  { key: "endDate", label: "End" },
                  { key: "duration", label: "Duration" },
                  { key: "status", label: "Status" },
                  { key: "basePrice", label: "Base" },
                  { key: "extras", label: "Extras" },
                  { key: "discount", label: "Discount" },
                  { key: "total", label: "Total" },
                ].map(col => (
                  <th key={col.key} className={`py-2 font-medium cursor-pointer hover:text-foreground transition-colors ${["basePrice", "extras", "discount", "total", "duration"].includes(col.key) ? "text-right" : "text-left"}`}
                    onClick={() => handleSort(col.key)}>
                    {col.label}{sortIcon(col.key)}
                  </th>
                ))}
              </tr></thead>
              <tbody>
                {pagedRows.map((b) => (
                  <tr key={b.id} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                    <td className="py-2 font-mono text-xs">{b.reservationNumber}</td>
                    <td className="py-2">{b.customer}</td>
                    <td className="py-2">{b.vehicle}</td>
                    <td className="py-2 text-muted-foreground">{b.startDate ? format(new Date(b.startDate), "MMM dd") : "—"}</td>
                    <td className="py-2 text-muted-foreground">{b.endDate ? format(new Date(b.endDate), "MMM dd") : "—"}</td>
                    <td className="py-2 text-right">{b.duration}d</td>
                    <td className="py-2">
                      <Badge variant={b.status === "cancelled" ? "destructive" : b.status === "completed" ? "default" : "secondary"} className="text-xs">
                        {b.status}
                      </Badge>
                    </td>
                    <td className="py-2 text-right">{fmtCurrency(b.basePrice)}</td>
                    <td className="py-2 text-right">{b.extras > 0 ? fmtCurrency(b.extras) : "—"}</td>
                    <td className="py-2 text-right">{b.discount > 0 ? <span className="text-destructive">-{fmtCurrency(b.discount)}</span> : "—"}</td>
                    <td className="py-2 text-right font-medium">{fmtCurrency(b.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between mt-3 text-sm text-muted-foreground">
            <span>Showing {totalFiltered > 0 ? tablePage * PAGE_SIZE + 1 : 0}–{Math.min((tablePage + 1) * PAGE_SIZE, totalFiltered)} of {totalFiltered}</span>
            <div className="flex gap-2">
              <button onClick={() => setTablePage(p => Math.max(0, p - 1))} disabled={tablePage === 0} className="px-2 py-1 rounded border border-border disabled:opacity-50 hover:bg-muted transition-colors">Prev</button>
              <button onClick={() => setTablePage(p => Math.min(totalPages - 1, p + 1))} disabled={tablePage >= totalPages - 1} className="px-2 py-1 rounded border border-border disabled:opacity-50 hover:bg-muted transition-colors">Next</button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
