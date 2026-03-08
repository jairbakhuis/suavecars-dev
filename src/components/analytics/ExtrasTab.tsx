import { useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAnalyticsContext } from "@/contexts/AnalyticsContext";
import { useExtrasAnalytics } from "@/hooks/use-analytics";
import { useCurrency } from "@/hooks/use-currency";
import { generateCsvString, downloadCsv } from "@/lib/export/csv-utils";
import { format } from "date-fns";
import { Package, DollarSign, Percent } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";

const COLORS = ["hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))", "hsl(var(--chart-4))", "hsl(var(--chart-5))"];

export function ExtrasTab() {
  const { dateRange, setExportFn } = useAnalyticsContext();
  const { data, isLoading } = useExtrasAnalytics(dateRange);
  const { format: fmtCurrency } = useCurrency();

  useEffect(() => {
    if (!data) { setExportFn(null); return; }
    setExportFn(() => {
      const headers = ["Extra", "Count", "Revenue"];
      const rows = data.extras.map((e) => [e.name, String(e.count), String(e.revenue)]);
      downloadCsv(generateCsvString(headers, rows), `extras-${format(dateRange.from, "yyyy-MM-dd")}.csv`);
    });
    return () => setExportFn(null);
  }, [data, dateRange]);

  if (isLoading) return <div className="space-y-6">{Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>;
  if (!data || data.extras.length === 0) return <p className="text-center text-muted-foreground py-20">No extras data for this period.</p>;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="rounded-lg bg-accent/10 p-2"><DollarSign className="h-5 w-5 text-accent" /></div>
          <div><p className="text-xs text-muted-foreground">Extras Revenue</p><p className="text-xl font-bold">{fmtCurrency(data.totalRevenue)}</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="rounded-lg bg-accent/10 p-2"><Package className="h-5 w-5 text-accent" /></div>
          <div><p className="text-xs text-muted-foreground">Unique Extras Sold</p><p className="text-xl font-bold">{data.extras.length}</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="rounded-lg bg-accent/10 p-2"><Percent className="h-5 w-5 text-accent" /></div>
          <div><p className="text-xs text-muted-foreground">Attach Rate</p><p className="text-xl font-bold">{data.attachRate}%</p></div>
        </CardContent></Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Popular Extras</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.extras.slice(0, 10)} layout="vertical" margin={{ left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} width={100} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="count" fill="hsl(var(--chart-1))" radius={[0, 4, 4, 0]} animationDuration={400} name="Sold" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Revenue by Extra</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.extras.slice(0, 5)} cx="50%" cy="50%" outerRadius={80} dataKey="revenue" nameKey="name" animationDuration={400}
                    label={({ name }) => name} labelLine={false}>
                    {data.extras.slice(0, 5).map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => [fmtCurrency(v), "Revenue"]} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
