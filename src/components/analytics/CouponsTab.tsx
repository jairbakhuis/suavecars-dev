import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAnalyticsContext } from "@/contexts/AnalyticsContext";
import { useCouponAnalytics } from "@/hooks/use-analytics";
import { useCurrency } from "@/hooks/use-currency";
import { generateCsvString, downloadCsv } from "@/lib/export/csv-utils";
import { format } from "date-fns";
import { Tag, Percent, DollarSign, TicketCheck, TrendingUp, Award } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, ComposedChart, Line,
} from "recharts";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

const PIE_COLORS = ["hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))", "hsl(var(--chart-4))", "hsl(var(--chart-5))"];

function usageColor(val: number) {
  if (val >= 80) return "text-red-600 dark:text-red-400";
  if (val >= 50) return "text-amber-600 dark:text-amber-400";
  return "text-green-600 dark:text-green-400";
}

export function CouponsTab() {
  const { dateRange, effectiveGranularity, setExportFn } = useAnalyticsContext();
  const { data, isLoading } = useCouponAnalytics(dateRange, effectiveGranularity);
  const { format: fmtCurrency } = useCurrency();
  const [perfPage, setPerfPage] = useState(0);
  const PAGE_SIZE = 25;

  useEffect(() => {
    if (!data) { setExportFn(null); return; }
    setExportFn(() => {
      const headers = ["Code", "Type", "Discount", "Redemptions", "Limit", "Usage %", "Discount Given", "Revenue Influenced", "Avg Booking Value", "Status"];
      const rows = data.couponPerformance.map((c: any) => [
        c.code, c.type, String(c.discountValue), String(c.redemptions), String(c.limit || "∞"),
        String(c.usagePercent), String(c.discountGiven), String(c.revenueInfluenced),
        String(c.avgBookingValue), c.isActive ? "Active" : "Inactive",
      ]);
      downloadCsv(generateCsvString(headers, rows), `coupons-${format(dateRange.from, "yyyy-MM-dd")}.csv`);
    });
    return () => setExportFn(null);
  }, [data, dateRange]);

  if (isLoading) return <div className="space-y-6">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>;
  if (!data) return <p className="text-center text-muted-foreground py-20">No coupon data for this period. Try expanding the date range.</p>;

  const pagedPerf = data.couponPerformance.slice(perfPage * PAGE_SIZE, (perfPage + 1) * PAGE_SIZE);
  const totalPages = Math.ceil(data.couponPerformance.length / PAGE_SIZE);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          { icon: Tag, label: "Active Coupons", value: String(data.activeCoupons) },
          { icon: TicketCheck, label: "Total Redemptions", value: String(data.totalRedemptions) },
          { icon: DollarSign, label: "Total Discount Given", value: fmtCurrency(data.totalDiscountGiven) },
          { icon: TrendingUp, label: "Revenue Influenced", value: fmtCurrency(data.totalRevenueInfluenced) },
          { icon: Percent, label: "Avg Discount/Booking", value: fmtCurrency(data.avgDiscountPerBooking) },
          { icon: Award, label: "Most Used Coupon", value: data.mostUsed?.code || "N/A", sub: data.mostUsed ? `${data.mostUsed.redemptions} uses` : undefined },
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

      {/* Redemptions Over Time */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Coupon Redemptions Over Time</CardTitle></CardHeader>
        <CardContent>
          {data.redemptionTimeSeries.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No redemptions in this period</p>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data.redemptionTimeSeries}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} angle={-30} textAnchor="end" height={50} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11 }} allowDecimals={false} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                    formatter={(v: number, name: string) => [name === "Discount Value" ? fmtCurrency(v) : v, name]} />
                  <Legend />
                  <Bar yAxisId="left" dataKey="redemptions" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} animationDuration={400} name="Redemptions" />
                  <Line yAxisId="right" type="monotone" dataKey="discountValue" stroke="hsl(var(--chart-5))" strokeWidth={2} dot={false} animationDuration={400} name="Discount Value" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Coupon Performance Table */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Coupon Performance</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-muted-foreground">
                <th className="text-left py-2 font-medium">Code</th>
                <th className="text-left py-2 font-medium">Type</th>
                <th className="text-right py-2 font-medium">Discount</th>
                <th className="text-right py-2 font-medium">Redemptions</th>
                <th className="text-right py-2 font-medium">Limit</th>
                <th className="text-right py-2 font-medium">Usage %</th>
                <th className="text-right py-2 font-medium">Discount Given</th>
                <th className="text-right py-2 font-medium">Revenue Influenced</th>
                <th className="text-right py-2 font-medium">Avg Booking</th>
                <th className="text-center py-2 font-medium">Status</th>
                <th className="text-right py-2 font-medium">Expiry</th>
              </tr></thead>
              <tbody>
                {pagedPerf.map((c: any) => (
                  <tr key={c.code} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                    <td className="py-2 font-medium font-mono">{c.code}</td>
                    <td className="py-2 text-muted-foreground capitalize">{c.type}</td>
                    <td className="py-2 text-right">{c.type === "percentage" ? `${c.discountValue}%` : fmtCurrency(c.discountValue)}</td>
                    <td className="py-2 text-right">{c.redemptions}</td>
                    <td className="py-2 text-right">{c.limit || "∞"}</td>
                    <td className={cn("py-2 text-right font-medium", c.limit ? usageColor(c.usagePercent) : "text-muted-foreground")}>
                      {c.limit ? `${c.usagePercent}%` : "—"}
                    </td>
                    <td className="py-2 text-right">{fmtCurrency(c.discountGiven)}</td>
                    <td className="py-2 text-right">{fmtCurrency(c.revenueInfluenced)}</td>
                    <td className="py-2 text-right">{fmtCurrency(c.avgBookingValue)}</td>
                    <td className="py-2 text-center">
                      <Badge variant={c.isActive ? "default" : "secondary"} className="text-[10px]">
                        {c.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="py-2 text-right text-xs text-muted-foreground">
                      {c.expiry ? format(new Date(c.expiry), "MMM dd, yyyy") : "No expiry"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.couponPerformance.length > PAGE_SIZE && (
              <div className="flex items-center justify-between mt-3">
                <p className="text-xs text-muted-foreground">
                  Showing {perfPage * PAGE_SIZE + 1}–{Math.min((perfPage + 1) * PAGE_SIZE, data.couponPerformance.length)} of {data.couponPerformance.length}
                </p>
                <div className="flex gap-2">
                  <button onClick={() => setPerfPage(Math.max(0, perfPage - 1))} disabled={perfPage === 0}
                    className="text-xs px-2 py-1 rounded border border-border disabled:opacity-40 hover:bg-muted transition-colors">Prev</button>
                  <button onClick={() => setPerfPage(Math.min(totalPages - 1, perfPage + 1))} disabled={perfPage >= totalPages - 1}
                    className="text-xs px-2 py-1 rounded border border-border disabled:opacity-40 hover:bg-muted transition-colors">Next</button>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Discount Type Breakdown — Donut */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Discount Type Breakdown</CardTitle></CardHeader>
          <CardContent>
            {data.discountTypeBreakdown.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No data</p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data.discountTypeBreakdown} cx="50%" cy="50%" innerRadius={50} outerRadius={80}
                      dataKey="count" nameKey="type" animationDuration={400}
                      label={({ type, count }: any) => `${type} (${count})`} labelLine={false}>
                      {data.discountTypeBreakdown.map((_: any, i: number) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: number, name: string) => [v, name]} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Top Coupon Users */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Top Coupon Users</CardTitle></CardHeader>
          <CardContent>
            {data.topCouponUsers.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No coupon users in this period</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-muted-foreground">
                    <th className="text-left py-2 font-medium">Customer</th>
                    <th className="text-right py-2 font-medium">Coupons Used</th>
                    <th className="text-right py-2 font-medium">Total Discount</th>
                    <th className="text-right py-2 font-medium">Total Spent</th>
                  </tr></thead>
                  <tbody>
                    {data.topCouponUsers.slice(0, 10).map((u: any) => (
                      <tr key={u.clientId} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                        <td className="py-2 font-medium">{u.name}</td>
                        <td className="py-2 text-right">{u.couponsUsed}</td>
                        <td className="py-2 text-right text-red-600 dark:text-red-400">{fmtCurrency(u.totalDiscount)}</td>
                        <td className="py-2 text-right">{fmtCurrency(u.totalSpent)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}