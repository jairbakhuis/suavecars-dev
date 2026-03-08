import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAnalyticsContext } from "@/contexts/AnalyticsContext";
import { useFleetAnalytics } from "@/hooks/use-analytics";
import { useCurrency } from "@/hooks/use-currency";
import { generateCsvString, downloadCsv } from "@/lib/export/csv-utils";
import { format } from "date-fns";
import { Car, Gauge, TrendingUp, Trophy, TrendingDown, Clock } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, LineChart, Line,
} from "recharts";
import { cn } from "@/lib/utils";

const STATUS_COLORS: Record<string, string> = {
  available: "hsl(var(--status-available))",
  rented: "hsl(var(--status-rented))",
  maintenance: "hsl(var(--status-maintenance))",
  reserved: "hsl(var(--status-reserved))",
  sold: "hsl(var(--muted-foreground))",
};

const CATEGORY_COLORS = [
  "hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))",
  "hsl(var(--chart-4))", "hsl(var(--chart-5))",
];

function utilizationColor(val: number) {
  if (val >= 70) return "text-green-600 dark:text-green-400";
  if (val >= 40) return "text-amber-600 dark:text-amber-400";
  return "text-red-600 dark:text-red-400";
}

export function FleetTab() {
  const { dateRange, effectiveGranularity, setExportFn } = useAnalyticsContext();
  const { data, isLoading } = useFleetAnalytics(dateRange, effectiveGranularity);
  const { format: fmtCurrency } = useCurrency();
  const [perfPage, setPerfPage] = useState(0);
  const [catMetric, setCatMetric] = useState<"bookings" | "revenue" | "utilization">("bookings");
  const PAGE_SIZE = 25;

  useEffect(() => {
    if (!data) { setExportFn(null); return; }
    setExportFn(() => {
      const headers = ["Vehicle", "Plate", "Category", "Bookings", "Rental Days", "Revenue", "Utilization %", "Avg Duration", "Avg Daily Rate"];
      const rows = data.vehiclePerformance.map((v: any) => [
        v.name, v.plate, v.category, String(v.bookings), String(v.rentalDays),
        String(v.revenue), String(v.utilization), String(v.avgDuration), String(v.avgDailyRate),
      ]);
      downloadCsv(generateCsvString(headers, rows), `fleet-${format(dateRange.from, "yyyy-MM-dd")}.csv`);
    });
    return () => setExportFn(null);
  }, [data, dateRange]);

  if (isLoading) return <div className="space-y-6">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>;
  if (!data) return <p className="text-center text-muted-foreground py-20">No data for this period. Try expanding the date range.</p>;

  const pagedPerf = data.vehiclePerformance.slice(perfPage * PAGE_SIZE, (perfPage + 1) * PAGE_SIZE);
  const totalPerfPages = Math.ceil(data.vehiclePerformance.length / PAGE_SIZE);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          { icon: Car, label: "Total Vehicles", value: String(data.totalVehicles) },
          { icon: Gauge, label: "Fleet Utilization Today", value: `${data.fleetUtilizationToday}%` },
          { icon: TrendingUp, label: "Avg Utilization (Period)", value: `${data.avgUtilization}%` },
          { icon: Trophy, label: "Most Rented", value: data.mostRented ? `${data.mostRented.name}` : "N/A", sub: data.mostRented?.plate },
          { icon: TrendingDown, label: "Least Rented", value: data.leastRented ? `${data.leastRented.name}` : "N/A", sub: data.leastRented?.plate },
          { icon: Clock, label: "Avg Rental Duration", value: `${data.avgRentalDuration} days` },
        ].map(({ icon: Icon, label, value, sub }: any) => (
          <Card key={label}><CardContent className="p-4 flex items-center gap-3">
            <div className="rounded-lg bg-accent/10 p-2"><Icon className="h-5 w-5 text-accent" /></div>
            <div>
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-xl font-bold">{value}</p>
              {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
            </div>
          </CardContent></Card>
        ))}
      </div>

      {/* Fleet Utilization Over Time */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Fleet Utilization Over Time</CardTitle></CardHeader>
        <CardContent>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.utilizationOverTime}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} angle={-30} textAnchor="end" height={50} />
                <YAxis tick={{ fontSize: 11 }} domain={[0, 100]} unit="%" />
                <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                  formatter={(v: number) => [`${v}%`]} />
                <Legend />
                {data.categories.map((cat: string, i: number) => (
                  <Line key={cat} type="monotone" dataKey={cat} stroke={CATEGORY_COLORS[i % CATEGORY_COLORS.length]}
                    strokeWidth={2} dot={false} animationDuration={400} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Vehicle Performance Table */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Vehicle Performance</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-muted-foreground">
                <th className="text-left py-2 font-medium">Vehicle</th>
                <th className="text-left py-2 font-medium">Category</th>
                <th className="text-right py-2 font-medium">Bookings</th>
                <th className="text-right py-2 font-medium">Rental Days</th>
                <th className="text-right py-2 font-medium">Revenue</th>
                <th className="text-right py-2 font-medium">Utilization</th>
                <th className="text-right py-2 font-medium">Avg Duration</th>
                <th className="text-right py-2 font-medium">Avg Rate</th>
                <th className="text-right py-2 font-medium">Last Rented</th>
              </tr></thead>
              <tbody>
                {pagedPerf.map((v: any) => (
                  <tr key={v.vehicleId} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                    <td className="py-2">
                      <div className="font-medium">{v.name}</div>
                      <div className="text-xs text-muted-foreground">{v.plate}</div>
                    </td>
                    <td className="py-2 text-muted-foreground">{v.category}</td>
                    <td className="py-2 text-right">{v.bookings}</td>
                    <td className="py-2 text-right">{v.rentalDays}</td>
                    <td className="py-2 text-right">{fmtCurrency(v.revenue)}</td>
                    <td className={cn("py-2 text-right font-medium", utilizationColor(v.utilization))}>{v.utilization}%</td>
                    <td className="py-2 text-right">{v.avgDuration}d</td>
                    <td className="py-2 text-right">{fmtCurrency(v.avgDailyRate)}</td>
                    <td className="py-2 text-right text-muted-foreground text-xs">
                      {v.lastRented ? format(new Date(v.lastRented), "MMM dd, yyyy") : "Never"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.vehiclePerformance.length > 0 && (
              <div className="flex items-center justify-between mt-3">
                <p className="text-xs text-muted-foreground">
                  Showing {perfPage * PAGE_SIZE + 1}–{Math.min((perfPage + 1) * PAGE_SIZE, data.vehiclePerformance.length)} of {data.vehiclePerformance.length}
                </p>
                <div className="flex gap-2">
                  <button onClick={() => setPerfPage(Math.max(0, perfPage - 1))} disabled={perfPage === 0}
                    className="text-xs px-2 py-1 rounded border border-border disabled:opacity-40 hover:bg-muted transition-colors">Prev</button>
                  <button onClick={() => setPerfPage(Math.min(totalPerfPages - 1, perfPage + 1))} disabled={perfPage >= totalPerfPages - 1}
                    className="text-xs px-2 py-1 rounded border border-border disabled:opacity-40 hover:bg-muted transition-colors">Next</button>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Availability Heatmap */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Availability Heatmap</CardTitle></CardHeader>
        <CardContent>
          {(() => {
            // Build weeks grid: columns = weeks, rows = days of week (0=Sun..6=Sat)
            const days: any[] = data.heatmap;
            if (days.length === 0) return <p className="text-sm text-muted-foreground py-8 text-center">No heatmap data available.</p>;

            // Group into weeks (Sun-start)
            const weeks: (any | null)[][] = [];
            let currentWeek: (any | null)[] = [];

            // Pad first week with nulls for days before the range start
            const firstDow = new Date(days[0].date).getDay();
            for (let i = 0; i < firstDow; i++) currentWeek.push(null);

            days.forEach((day) => {
              if (currentWeek.length === 7) {
                weeks.push(currentWeek);
                currentWeek = [];
              }
              currentWeek.push(day);
            });
            // Pad last week
            while (currentWeek.length < 7) currentWeek.push(null);
            weeks.push(currentWeek);

            const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

            // Determine month labels for the top axis
            const monthLabels: { label: string; colStart: number }[] = [];
            let lastMonth = "";
            weeks.forEach((week, wi) => {
              const firstDay = week.find((d) => d !== null);
              if (firstDay) {
                const m = format(new Date(firstDay.date), "MMM yyyy");
                if (m !== lastMonth) {
                  monthLabels.push({ label: format(new Date(firstDay.date), "MMM"), colStart: wi });
                  lastMonth = m;
                }
              }
            });

            return (
              <div className="overflow-x-auto">
                <div className="inline-flex flex-col gap-0">
                  {/* Month labels row */}
                  <div className="flex ml-8">
                    {weeks.map((_, wi) => {
                      const ml = monthLabels.find((m) => m.colStart === wi);
                      return (
                        <div key={wi} className="w-[14px] mx-[1px] text-[9px] text-muted-foreground leading-none">
                          {ml ? ml.label : ""}
                        </div>
                      );
                    })}
                  </div>
                  {/* Grid: 7 rows (days of week) × N cols (weeks) */}
                  {dayLabels.map((label, dow) => (
                    <div key={dow} className="flex items-center">
                      <span className="w-8 text-[9px] text-muted-foreground text-right pr-1 shrink-0">
                        {dow % 2 === 1 ? label : ""}
                      </span>
                      <div className="flex gap-[2px]">
                        {weeks.map((week, wi) => {
                          const cell = week[dow];
                          if (!cell) return <div key={wi} className="w-[12px] h-[12px]" />;
                          const opacity = Math.max(0.06, Math.min(cell.utilization, 100) / 100);
                          return (
                            <div
                              key={wi}
                              className="w-[12px] h-[12px] rounded-[2px] border border-border/50 relative group cursor-default"
                              style={{ backgroundColor: `hsl(var(--chart-1) / ${opacity})` }}
                            >
                              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 hidden group-hover:block z-10
                                bg-popover text-popover-foreground text-[10px] px-2 py-1 rounded shadow-md whitespace-nowrap border border-border pointer-events-none">
                                {format(new Date(cell.date), "MMM d, yyyy")}: {cell.rented}/{cell.total} vehicles ({cell.utilization}%)
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                {/* Legend */}
                <div className="flex items-center gap-2 mt-3 text-xs text-muted-foreground">
                  <span>Less</span>
                  {[0.06, 0.25, 0.5, 0.75, 1].map((o) => (
                    <div key={o} className="w-3 h-3 rounded-[2px] border border-border/50" style={{ backgroundColor: `hsl(var(--chart-1) / ${o})` }} />
                  ))}
                  <span>More</span>
                </div>
              </div>
            );
          })()}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Vehicle Category Comparison */}
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-base">Category Comparison</CardTitle>
            <Select value={catMetric} onValueChange={(v: any) => setCatMetric(v)}>
              <SelectTrigger className="w-[130px] h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="bookings">Bookings</SelectItem>
                <SelectItem value="revenue">Revenue</SelectItem>
                <SelectItem value="utilization">Utilization %</SelectItem>
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.categoryComparison}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                    formatter={(v: number) => [catMetric === "revenue" ? fmtCurrency(v) : catMetric === "utilization" ? `${v}%` : v]} />
                  <Bar dataKey={catMetric} fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} animationDuration={400} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Fleet Status */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Fleet Status</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.fleetStatusDist} cx="50%" cy="50%" outerRadius={85} dataKey="count" nameKey="status" animationDuration={400}
                    label={({ status, count }: any) => `${status} (${count})`} labelLine={false}>
                    {data.fleetStatusDist.map((entry: any) => <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || "hsl(var(--muted))"} />)}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Idle Vehicles */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Idle Vehicles</CardTitle></CardHeader>
        <CardContent>
          {data.idleVehicles.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">All vehicles had bookings in this period 🎉</p>
          ) : (
            <>
              <p className="text-xs text-muted-foreground mb-3">These vehicles had no bookings in the selected period.</p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-muted-foreground">
                    <th className="text-left py-2 font-medium">Vehicle</th>
                    <th className="text-left py-2 font-medium">Category</th>
                    <th className="text-right py-2 font-medium">Last Booking Date</th>
                    <th className="text-right py-2 font-medium">Days Idle</th>
                  </tr></thead>
                  <tbody>
                    {data.idleVehicles.map((v: any) => (
                      <tr key={v.vehicleId} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                        <td className="py-2">
                          <div className="font-medium">{v.name}</div>
                          <div className="text-xs text-muted-foreground">{v.plate}</div>
                        </td>
                        <td className="py-2 text-muted-foreground">{v.category}</td>
                        <td className="py-2 text-right text-muted-foreground">
                          {v.lastRented ? format(new Date(v.lastRented), "MMM dd, yyyy") : "Never"}
                        </td>
                        <td className="py-2 text-right font-medium text-red-600 dark:text-red-400">
                          {v.daysIdle != null ? `${v.daysIdle}d` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
