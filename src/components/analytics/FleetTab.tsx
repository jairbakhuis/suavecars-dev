import { useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAnalyticsContext } from "@/contexts/AnalyticsContext";
import { useFleetAnalytics } from "@/hooks/use-analytics";
import { useCurrency } from "@/hooks/use-currency";
import { generateCsvString, downloadCsv } from "@/lib/export/csv-utils";
import { format } from "date-fns";
import { Car, Wrench, TrendingUp } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";

const STATUS_COLORS: Record<string, string> = {
  available: "hsl(var(--status-available))",
  rented: "hsl(var(--status-rented))",
  maintenance: "hsl(var(--status-maintenance))",
  reserved: "hsl(var(--status-reserved))",
  sold: "hsl(var(--muted-foreground))",
};

export function FleetTab() {
  const { dateRange, setExportFn } = useAnalyticsContext();
  const { data, isLoading } = useFleetAnalytics(dateRange);
  const { format: fmtCurrency } = useCurrency();

  useEffect(() => {
    if (!data) { setExportFn(null); return; }
    setExportFn(() => {
      const headers = ["Vehicle", "Bookings", "Revenue", "Maintenance Cost"];
      const rows = data.vehicleRanking.map((v) => [v.name, String(v.bookings), String(v.revenue), String(v.maintenanceCost)]);
      downloadCsv(generateCsvString(headers, rows), `fleet-${format(dateRange.from, "yyyy-MM-dd")}.csv`);
    });
    return () => setExportFn(null);
  }, [data, dateRange]);

  if (isLoading) return <div className="space-y-6">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>;
  if (!data) return <p className="text-center text-muted-foreground py-20">No data for this period.</p>;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="rounded-lg bg-accent/10 p-2"><Car className="h-5 w-5 text-accent" /></div>
          <div><p className="text-xs text-muted-foreground">Total Vehicles</p><p className="text-xl font-bold">{data.totalVehicles}</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="rounded-lg bg-accent/10 p-2"><TrendingUp className="h-5 w-5 text-accent" /></div>
          <div><p className="text-xs text-muted-foreground">Total Bookings</p><p className="text-xl font-bold">{data.vehicleRanking.reduce((s, v) => s + v.bookings, 0)}</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="rounded-lg bg-accent/10 p-2"><Wrench className="h-5 w-5 text-accent" /></div>
          <div><p className="text-xs text-muted-foreground">Maintenance Costs</p><p className="text-xl font-bold">{fmtCurrency(data.totalMaintenanceCost)}</p></div>
        </CardContent></Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Vehicle Utilization Ranking */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Vehicle Utilization Ranking</CardTitle></CardHeader>
          <CardContent>
            {data.vehicleRanking.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No data</p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.vehicleRanking.slice(0, 10)} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} width={120} />
                    <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                    <Bar dataKey="bookings" fill="hsl(var(--chart-1))" radius={[0, 4, 4, 0]} animationDuration={400} name="Bookings" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Fleet Status Distribution */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Fleet Status</CardTitle></CardHeader>
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.fleetStatusDist} cx="50%" cy="50%" outerRadius={85} dataKey="count" nameKey="status" animationDuration={400}
                    label={({ status, count }) => `${status} (${count})`} labelLine={false}>
                    {data.fleetStatusDist.map((entry) => <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || "hsl(var(--muted))"} />)}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Revenue per Vehicle Table */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Revenue per Vehicle</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-muted-foreground">
                <th className="text-left py-2 font-medium">Vehicle</th>
                <th className="text-right py-2 font-medium">Bookings</th>
                <th className="text-right py-2 font-medium">Revenue</th>
                <th className="text-right py-2 font-medium">Maintenance</th>
                <th className="text-right py-2 font-medium">Net</th>
              </tr></thead>
              <tbody>
                {data.vehicleRanking.slice(0, 25).map((v) => (
                  <tr key={v.vehicleId} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                    <td className="py-2 font-medium">{v.name}</td>
                    <td className="py-2 text-right">{v.bookings}</td>
                    <td className="py-2 text-right">{fmtCurrency(v.revenue)}</td>
                    <td className="py-2 text-right">{fmtCurrency(v.maintenanceCost)}</td>
                    <td className="py-2 text-right font-medium">{fmtCurrency(v.revenue - v.maintenanceCost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.vehicleRanking.length > 0 && (
              <p className="text-xs text-muted-foreground mt-2">Showing 1–{Math.min(25, data.vehicleRanking.length)} of {data.vehicleRanking.length}</p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
