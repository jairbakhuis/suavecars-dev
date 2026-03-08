import { useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAnalyticsContext } from "@/contexts/AnalyticsContext";
import { useBookingAnalytics } from "@/hooks/use-analytics";
import { useCurrency } from "@/hooks/use-currency";
import { generateCsvString, downloadCsv } from "@/lib/export/csv-utils";
import { format } from "date-fns";
import { CalendarCheck, Clock, XCircle, Timer } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";

const STATUS_COLORS: Record<string, string> = {
  confirmed: "hsl(var(--chart-1))",
  completed: "hsl(var(--chart-2))",
  pending: "hsl(var(--chart-3))",
  active: "hsl(var(--chart-4))",
  cancelled: "hsl(var(--chart-5))",
};

export function BookingsTab() {
  const { dateRange, setExportFn } = useAnalyticsContext();
  const { data, isLoading } = useBookingAnalytics(dateRange);
  const { format: fmtCurrency } = useCurrency();

  useEffect(() => {
    if (!data) { setExportFn(null); return; }
    setExportFn(() => {
      const headers = ["Metric", "Value"];
      const rows = [
        ["Total Bookings", String(data.totalBookings)],
        ["Avg Duration (days)", String(data.avgDuration)],
        ["Avg Lead Time (days)", String(data.avgLeadTime)],
        ["Cancellation Rate (%)", String(data.cancellationRate)],
        ["Avg Daily Rate", String(data.avgDailyRate.toFixed(2))],
      ];
      downloadCsv(generateCsvString(headers, rows), `bookings-${format(dateRange.from, "yyyy-MM-dd")}.csv`);
    });
    return () => setExportFn(null);
  }, [data, dateRange]);

  if (isLoading) return <div className="space-y-6">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>;
  if (!data) return <p className="text-center text-muted-foreground py-20">No data for this period.</p>;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card><CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1"><CalendarCheck className="h-4 w-4 text-accent" /><p className="text-xs text-muted-foreground">Total Bookings</p></div>
          <p className="text-xl font-bold">{data.totalBookings.toLocaleString()}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1"><Clock className="h-4 w-4 text-accent" /><p className="text-xs text-muted-foreground">Avg Duration</p></div>
          <p className="text-xl font-bold">{data.avgDuration} days</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1"><Timer className="h-4 w-4 text-accent" /><p className="text-xs text-muted-foreground">Avg Lead Time</p></div>
          <p className="text-xl font-bold">{data.avgLeadTime} days</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1"><XCircle className="h-4 w-4 text-destructive" /><p className="text-xs text-muted-foreground">Cancellation Rate</p></div>
          <p className="text-xl font-bold">{data.cancellationRate}%</p>
        </CardContent></Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status Breakdown */}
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
      </div>
    </div>
  );
}
