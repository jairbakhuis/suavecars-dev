import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAnalyticsContext } from "@/contexts/AnalyticsContext";
import { useRevenueAnalytics } from "@/hooks/use-analytics";
import { useCurrency } from "@/hooks/use-currency";
import { generateCsvString, downloadCsv } from "@/lib/export/csv-utils";
import { format } from "date-fns";
import { DollarSign, CreditCard, Receipt, TrendingDown, Gauge, CarFront } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, LineChart, Line, ComposedChart,
} from "recharts";

const PIE_COLORS = [
  "hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))",
  "hsl(var(--chart-4))", "hsl(var(--chart-5))",
];

export function RevenueTab() {
  const { dateRange, effectiveGranularity, setExportFn } = useAnalyticsContext();
  const { data, isLoading } = useRevenueAnalytics(dateRange, effectiveGranularity);
  const { format: fmtCurrency } = useCurrency();
  const [tablePage, setTablePage] = useState(0);
  const PAGE_SIZE = 25;

  useEffect(() => {
    if (!data) { setExportFn(null); return; }
    setExportFn(() => {
      const headers = ["Date", "Bookings", "Rental Revenue", "Extras Revenue", "Discounts", "Net Revenue"];
      const rows = data.dataTable.map((r: any) => [
        r.date, String(r.bookings), String(r.rentalRevenue), String(r.extrasRevenue),
        String(r.discounts), String(r.netRevenue),
      ]);
      downloadCsv(generateCsvString(headers, rows), `revenue-${format(dateRange.from, "yyyy-MM-dd")}.csv`);
    });
    return () => setExportFn(null);
  }, [data, dateRange]);

  if (isLoading) return <div className="space-y-6">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>;
  if (!data) return <p className="text-center text-muted-foreground py-20">No data for this period. Try expanding the date range.</p>;

  const pagedData = data.dataTable.slice(tablePage * PAGE_SIZE, (tablePage + 1) * PAGE_SIZE);
  const totalPages = Math.ceil(data.dataTable.length / PAGE_SIZE);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          { icon: DollarSign, label: "Total Revenue", value: fmtCurrency(data.totalRevenue) },
          { icon: Receipt, label: "Rental Revenue", value: fmtCurrency(data.rentalRevenue) },
          { icon: CreditCard, label: "Extras Revenue", value: fmtCurrency(data.extrasRevenue) },
          { icon: TrendingDown, label: "Total Discounts", value: fmtCurrency(data.totalDiscounts) },
          { icon: Gauge, label: "Avg Daily Rate", value: fmtCurrency(data.avgDailyRate) },
          { icon: CarFront, label: "Revenue Per Vehicle", value: fmtCurrency(data.revenuePerVehicle) },
        ].map(({ icon: Icon, label, value }) => (
          <Card key={label}><CardContent className="p-4 flex items-center gap-3">
            <div className="rounded-lg bg-accent/10 p-2"><Icon className="h-5 w-5 text-accent" /></div>
            <div><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-bold">{value}</p></div>
          </CardContent></Card>
        ))}
      </div>

      {/* Revenue Breakdown Over Time - Stacked Bar */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Revenue Breakdown Over Time</CardTitle></CardHeader>
        <CardContent>
          {data.revenueTimeSeries.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No data</p>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data.revenueTimeSeries}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} angle={-30} textAnchor="end" height={50} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                    formatter={(v: number, name: string) => [fmtCurrency(v), name === "rental" ? "Base Rental" : name === "extras" ? "Extras" : "Discounts"]} />
                  <Legend />
                  <Bar dataKey="rental" stackId="rev" fill="hsl(var(--chart-1))" radius={[0, 0, 0, 0]} animationDuration={400} name="Base Rental" />
                  <Bar dataKey="extras" stackId="rev" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} animationDuration={400} name="Extras" />
                  <Line type="monotone" dataKey="discounts" stroke="hsl(var(--chart-5))" strokeWidth={2} dot={false} animationDuration={400} name="Discounts" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revenue by Category - Donut */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Revenue by Vehicle Category</CardTitle></CardHeader>
          <CardContent>
            {data.revenueByCategory.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No data</p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data.revenueByCategory} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="amount" nameKey="category"
                      animationDuration={400} label={({ category, amount }) => `${category}: ${fmtCurrency(amount)}`} labelLine={false}>
                      {data.revenueByCategory.map((_: any, i: number) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: number) => [fmtCurrency(v), "Revenue"]} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Revenue by Payment Method */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Revenue by Payment Method</CardTitle></CardHeader>
          <CardContent>
            {data.revenueByPaymentMethod.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No data</p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.revenueByPaymentMethod} layout="vertical" margin={{ left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="method" tick={{ fontSize: 10 }} width={100} />
                    <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                      formatter={(v: number, name: string) => [name === "revenue" ? fmtCurrency(v) : v, name === "revenue" ? "Revenue" : "Bookings"]} />
                    <Bar dataKey="revenue" fill="hsl(var(--chart-1))" radius={[0, 4, 4, 0]} animationDuration={400} name="Revenue" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Discount & Coupon Impact */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Discount & Coupon Impact</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={[{
                name: "Period",
                before: data.couponImpact.revenueBeforeDiscounts,
                after: data.couponImpact.revenueAfterDiscounts,
                discount: data.couponImpact.totalDiscounts,
              }]}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                  formatter={(v: number) => [fmtCurrency(v)]} />
                <Bar yAxisId="left" dataKey="before" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} animationDuration={400} name="Before Discounts" />
                <Bar yAxisId="left" dataKey="after" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} animationDuration={400} name="After Discounts" />
                <Line yAxisId="right" type="monotone" dataKey="discount" stroke="hsl(var(--chart-5))" strokeWidth={2} name="Discount Amount" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          {data.couponImpact.coupons.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-muted-foreground">
                  <th className="text-left py-2 font-medium">Coupon Code</th>
                  <th className="text-right py-2 font-medium">Uses</th>
                  <th className="text-right py-2 font-medium">Discount Given</th>
                  <th className="text-right py-2 font-medium">Revenue Influenced</th>
                </tr></thead>
                <tbody>
                  {data.couponImpact.coupons.map((c: any) => (
                    <tr key={c.code} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                      <td className="py-2 font-medium font-mono">{c.code}</td>
                      <td className="py-2 text-right">{c.uses}</td>
                      <td className="py-2 text-right">{fmtCurrency(c.discount)}</td>
                      <td className="py-2 text-right">{fmtCurrency(c.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Revenue Data Table */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Revenue Data Table</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-muted-foreground">
                <th className="text-left py-2 font-medium">Date</th>
                <th className="text-right py-2 font-medium">Bookings</th>
                <th className="text-right py-2 font-medium">Rental Revenue</th>
                <th className="text-right py-2 font-medium">Extras Revenue</th>
                <th className="text-right py-2 font-medium">Discounts</th>
                <th className="text-right py-2 font-medium">Net Revenue</th>
              </tr></thead>
              <tbody>
                {pagedData.map((row: any) => (
                  <tr key={row.date} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                    <td className="py-2 font-medium">{row.date}</td>
                    <td className="py-2 text-right">{row.bookings}</td>
                    <td className="py-2 text-right">{fmtCurrency(row.rentalRevenue)}</td>
                    <td className="py-2 text-right">{fmtCurrency(row.extrasRevenue)}</td>
                    <td className="py-2 text-right">{fmtCurrency(row.discounts)}</td>
                    <td className="py-2 text-right font-medium">{fmtCurrency(row.netRevenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.dataTable.length > 0 && (
              <div className="flex items-center justify-between mt-3">
                <p className="text-xs text-muted-foreground">
                  Showing {tablePage * PAGE_SIZE + 1}–{Math.min((tablePage + 1) * PAGE_SIZE, data.dataTable.length)} of {data.dataTable.length}
                </p>
                <div className="flex gap-2">
                  <button onClick={() => setTablePage(Math.max(0, tablePage - 1))} disabled={tablePage === 0}
                    className="text-xs px-2 py-1 rounded border border-border disabled:opacity-40 hover:bg-muted transition-colors">Prev</button>
                  <button onClick={() => setTablePage(Math.min(totalPages - 1, tablePage + 1))} disabled={tablePage >= totalPages - 1}
                    className="text-xs px-2 py-1 rounded border border-border disabled:opacity-40 hover:bg-muted transition-colors">Next</button>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
