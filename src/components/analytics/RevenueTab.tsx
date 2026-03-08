import { useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAnalyticsContext } from "@/contexts/AnalyticsContext";
import { useRevenueAnalytics } from "@/hooks/use-analytics";
import { useCurrency } from "@/hooks/use-currency";
import { generateCsvString, downloadCsv } from "@/lib/export/csv-utils";
import { format } from "date-fns";
import { DollarSign, CreditCard, Receipt } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";

const PIE_COLORS = ["hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))", "hsl(var(--chart-5))"];

export function RevenueTab() {
  const { dateRange, setExportFn } = useAnalyticsContext();
  const { data, isLoading } = useRevenueAnalytics(dateRange);
  const { format: fmtCurrency } = useCurrency();

  useEffect(() => {
    if (!data) { setExportFn(null); return; }
    setExportFn(() => {
      const headers = ["Type", "Amount"];
      const rows = data.revenueByType.map((r) => [r.type, String(r.amount)]);
      downloadCsv(generateCsvString(headers, rows), `revenue-${format(dateRange.from, "yyyy-MM-dd")}.csv`);
    });
    return () => setExportFn(null);
  }, [data, dateRange]);

  if (isLoading) return <div className="space-y-6">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>;
  if (!data) return <p className="text-center text-muted-foreground py-20">No data for this period. Try expanding the date range.</p>;

  const totalPaidRevenue = data.revenueByType.reduce((s, r) => s + r.amount, 0);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="rounded-lg bg-accent/10 p-2"><DollarSign className="h-5 w-5 text-accent" /></div>
          <div><p className="text-xs text-muted-foreground">Total Revenue</p><p className="text-xl font-bold">{fmtCurrency(totalPaidRevenue)}</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="rounded-lg bg-accent/10 p-2"><Receipt className="h-5 w-5 text-accent" /></div>
          <div><p className="text-xs text-muted-foreground">Invoices</p><p className="text-xl font-bold">{data.invoices.length.toLocaleString()}</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="rounded-lg bg-accent/10 p-2"><CreditCard className="h-5 w-5 text-accent" /></div>
          <div><p className="text-xs text-muted-foreground">Paid Invoices</p><p className="text-xl font-bold">{data.invoices.filter((i: any) => i.payment_status === "paid").length}</p></div>
        </CardContent></Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revenue by Vehicle Model */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Revenue by Vehicle Model</CardTitle></CardHeader>
          <CardContent>
            {data.revenueByModel.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No data</p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.revenueByModel}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis dataKey="model" tick={{ fontSize: 10 }} angle={-30} textAnchor="end" height={60} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} formatter={(v: number) => [fmtCurrency(v), "Revenue"]} />
                    <Bar dataKey="amount" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} animationDuration={400} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Revenue by Invoice Type */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Revenue by Type</CardTitle></CardHeader>
          <CardContent>
            {data.revenueByType.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No data</p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data.revenueByType} cx="50%" cy="50%" outerRadius={80} dataKey="amount" nameKey="type" animationDuration={400}
                      label={({ type, amount }) => `${type}: ${fmtCurrency(amount)}`} labelLine={false}>
                      {data.revenueByType.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: number) => [fmtCurrency(v), "Amount"]} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Payment Status Distribution */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Payment Status Distribution</CardTitle></CardHeader>
        <CardContent>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.paymentStatusDist}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="count" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} animationDuration={400} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
