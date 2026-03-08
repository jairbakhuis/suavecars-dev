import { useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAnalyticsContext } from "@/contexts/AnalyticsContext";
import { useCouponAnalytics } from "@/hooks/use-analytics";
import { useCurrency } from "@/hooks/use-currency";
import { generateCsvString, downloadCsv } from "@/lib/export/csv-utils";
import { format } from "date-fns";
import { Tag, Percent, DollarSign, TicketCheck } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";

export function CouponsTab() {
  const { dateRange, setExportFn } = useAnalyticsContext();
  const { data, isLoading } = useCouponAnalytics(dateRange);
  const { format: fmtCurrency } = useCurrency();

  useEffect(() => {
    if (!data) { setExportFn(null); return; }
    setExportFn(() => {
      const headers = ["Coupon Code", "Times Used", "Total Discount"];
      const rows = data.topCoupons.map((c) => [c.code, String(c.count), String(c.discount)]);
      downloadCsv(generateCsvString(headers, rows), `coupons-${format(dateRange.from, "yyyy-MM-dd")}.csv`);
    });
    return () => setExportFn(null);
  }, [data, dateRange]);

  if (isLoading) return <div className="space-y-6">{Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>;
  if (!data) return <p className="text-center text-muted-foreground py-20">No coupon data for this period.</p>;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card><CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1"><Tag className="h-4 w-4 text-accent" /><p className="text-xs text-muted-foreground">Total Coupons</p></div>
          <p className="text-xl font-bold">{data.totalCoupons}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1"><TicketCheck className="h-4 w-4 text-accent" /><p className="text-xs text-muted-foreground">Active</p></div>
          <p className="text-xl font-bold">{data.activeCoupons}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1"><DollarSign className="h-4 w-4 text-accent" /><p className="text-xs text-muted-foreground">Total Discount</p></div>
          <p className="text-xl font-bold">{fmtCurrency(data.totalDiscountGiven)}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1"><Percent className="h-4 w-4 text-accent" /><p className="text-xs text-muted-foreground">Usage Rate</p></div>
          <p className="text-xl font-bold">{data.couponUsageRate}%</p>
        </CardContent></Card>
      </div>

      {/* Top Coupons Chart */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Most Used Coupons</CardTitle></CardHeader>
        <CardContent>
          {data.topCoupons.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No coupons used in this period</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.topCoupons.slice(0, 10)}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="code" tick={{ fontSize: 10 }} angle={-30} textAnchor="end" height={60} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                    formatter={(v: number, name: string) => [name === "discount" ? fmtCurrency(v) : v, name === "discount" ? "Discount" : "Uses"]} />
                  <Bar dataKey="count" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} animationDuration={400} name="Uses" />
                  <Bar dataKey="discount" fill="hsl(var(--chart-3))" radius={[4, 4, 0, 0]} animationDuration={400} name="Discount" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Coupon Table */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Coupon Performance</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-muted-foreground">
                <th className="text-left py-2 font-medium">Code</th>
                <th className="text-right py-2 font-medium">Times Used</th>
                <th className="text-right py-2 font-medium">Total Discount</th>
                <th className="text-right py-2 font-medium">Avg Discount</th>
              </tr></thead>
              <tbody>
                {data.topCoupons.map((c) => (
                  <tr key={c.code} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                    <td className="py-2 font-medium font-mono">{c.code}</td>
                    <td className="py-2 text-right">{c.count}</td>
                    <td className="py-2 text-right">{fmtCurrency(c.discount)}</td>
                    <td className="py-2 text-right">{fmtCurrency(c.count > 0 ? c.discount / c.count : 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
