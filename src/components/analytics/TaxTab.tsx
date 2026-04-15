import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAnalyticsContext } from "@/contexts/AnalyticsContext";
import { useTaxAnalytics } from "@/hooks/use-analytics";
import { useCurrency } from "@/hooks/use-currency";
import { generateCsvString, downloadCsv } from "@/lib/export/csv-utils";
import { format } from "date-fns";
import { Receipt, Clock, Percent } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, ComposedChart, Line,
} from "recharts";

const PIE_COLORS = [
  "hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))",
  "hsl(var(--chart-4))", "hsl(var(--chart-5))",
];

export function TaxTab() {
  const { dateRange, effectiveGranularity, setExportFn } = useAnalyticsContext();
  const { data, isLoading } = useTaxAnalytics(dateRange, effectiveGranularity);
  const { format: fmtCurrency } = useCurrency();
  const [tablePage, setTablePage] = useState(0);
  const PAGE_SIZE = 25;

  useEffect(() => {
    if (!data) { setExportFn(null); return; }
    setExportFn(() => {
      const headers = ["Date", "Reservations", "Revenue", "Tax Collected", "Tax Pending"];
      const rows = data.dataTable.map((r) => [
        r.date, String(r.reservations), String(r.revenue),
        String(r.taxCollected), String(r.taxPending),
      ]);
      downloadCsv(generateCsvString(headers, rows), `tax-overview-${format(dateRange.from, "yyyy-MM-dd")}.csv`);
    });
    return () => setExportFn(null);
  }, [data, dateRange]);

  if (isLoading) return <div className="space-y-6">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>;
  if (!data) return <p className="text-center text-muted-foreground py-20">No data for this period. Try expanding the date range.</p>;

  const pagedData = data.dataTable.slice(tablePage * PAGE_SIZE, (tablePage + 1) * PAGE_SIZE);
  const totalPages = Math.ceil(data.dataTable.length / PAGE_SIZE);

  return (
    <div className="space-y-6 animate-fade-in">
      <p className="text-xs text-muted-foreground -mt-2">Tax is allocated based on the rental service period (accrual basis), not the invoice date.</p>
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { icon: Receipt, label: "Tax Collected", value: fmtCurrency(data.totalTaxCollected), color: "text-green-600" },
          { icon: Clock, label: "Tax Pending", value: fmtCurrency(data.totalTaxPending), color: "text-amber-600" },
          { icon: Percent, label: "Effective Tax Rate", value: `${data.effectiveTaxRate.toFixed(1)}%`, color: "text-accent" },
        ].map(({ icon: Icon, label, value, color }) => (
          <Card key={label}><CardContent className="p-4 flex items-center gap-3">
            <div className="rounded-lg bg-accent/10 p-2"><Icon className={`h-5 w-5 ${color}`} /></div>
            <div><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-bold">{value}</p></div>
          </CardContent></Card>
        ))}
      </div>

      {/* Tax Over Time - Stacked Bar + Line */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Tax Over Time</CardTitle></CardHeader>
        <CardContent>
          {data.taxTimeSeries.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No data</p>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data.taxTimeSeries}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} angle={-30} textAnchor="end" height={50} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                    formatter={(v: number, name: string) => [fmtCurrency(v), name]} />
                  <Legend />
                  <Bar dataKey="collected" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} animationDuration={400} name="Tax Collected" />
                  <Line type="monotone" dataKey="pending" stroke="hsl(var(--chart-4))" strokeWidth={2} dot={false} animationDuration={400} name="Tax Pending" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tax by Invoice Type - Pie */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Tax by Invoice Type</CardTitle></CardHeader>
          <CardContent>
            {data.taxByType.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No data</p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data.taxByType} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="tax" nameKey="type"
                      animationDuration={400} label={({ type, tax }) => `${type}: ${fmtCurrency(tax)}`} labelLine={false}>
                      {data.taxByType.map((_: any, i: number) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: number) => [fmtCurrency(v), "Tax"]} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Summary Card */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Tax Summary</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex justify-between py-2 border-b">
              <span className="text-sm text-muted-foreground">Total Revenue (Paid)</span>
              <span className="font-medium">{fmtCurrency(data.totalRevenue)}</span>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-sm text-muted-foreground">Tax Collected</span>
              <span className="font-medium text-green-600">{fmtCurrency(data.totalTaxCollected)}</span>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-sm text-muted-foreground">Tax Pending</span>
              <span className="font-medium text-amber-600">{fmtCurrency(data.totalTaxPending)}</span>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-sm text-muted-foreground">Total Tax Liability</span>
              <span className="font-bold">{fmtCurrency(data.totalTaxCollected + data.totalTaxPending)}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-sm text-muted-foreground">Effective Tax Rate</span>
              <span className="font-medium">{data.effectiveTaxRate.toFixed(2)}%</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Data Table */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Tax Data Table</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-muted-foreground">
                <th className="text-left py-2 font-medium">Date</th>
                <th className="text-right py-2 font-medium">Reservations</th>
                <th className="text-right py-2 font-medium">Revenue</th>
                <th className="text-right py-2 font-medium">Tax Collected</th>
                <th className="text-right py-2 font-medium">Tax Pending</th>
              </tr></thead>
              <tbody>
                {pagedData.map((row) => (
                  <tr key={row.date} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                    <td className="py-2 font-medium">{row.date}</td>
                    <td className="py-2 text-right">{row.reservations}</td>
                    <td className="py-2 text-right">{fmtCurrency(row.revenue)}</td>
                    <td className="py-2 text-right">{fmtCurrency(row.taxCollected)}</td>
                    <td className="py-2 text-right">{fmtCurrency(row.taxPending)}</td>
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
