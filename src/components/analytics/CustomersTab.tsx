import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useAnalyticsContext } from "@/contexts/AnalyticsContext";
import { useCustomerAnalytics } from "@/hooks/use-analytics";
import { useCurrency } from "@/hooks/use-currency";
import { generateCsvString, downloadCsv } from "@/lib/export/csv-utils";
import { format } from "date-fns";
import { UserPlus, Users, Repeat, UserX, DollarSign, BarChart3, AlertTriangle, Tag } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  AreaChart, Area, Legend,
} from "recharts";

export function CustomersTab() {
  const { dateRange, effectiveGranularity, setExportFn } = useAnalyticsContext();
  const { data, isLoading } = useCustomerAnalytics(dateRange, effectiveGranularity);
  const { format: fmtCurrency } = useCurrency();
  const [tablePage, setTablePage] = useState(0);
  const [atRiskPage, setAtRiskPage] = useState(0);
  const PAGE_SIZE = 10;

  useEffect(() => {
    if (!data) { setExportFn(null); return; }
    setExportFn(() => {
      const headers = ["Customer", "Since", "Bookings", "Total Spent", "Avg Value", "Last Booking", "Special Pricing"];
      const rows = data.topCustomers.map((c) => [
        c.name, c.since ? format(new Date(c.since), "yyyy-MM-dd") : "", String(c.bookings),
        String(c.totalSpent.toFixed(2)), String(c.avgValue.toFixed(2)),
        c.lastBooking ? format(new Date(c.lastBooking), "yyyy-MM-dd") : "", c.hasExceptions ? "Yes" : "No",
      ]);
      downloadCsv(generateCsvString(headers, rows), `customers-${format(dateRange.from, "yyyy-MM-dd")}.csv`);
    });
    return () => setExportFn(null);
  }, [data, dateRange]);

  if (isLoading) return <div className="space-y-6">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>;
  if (!data) return <p className="text-center text-muted-foreground py-20">No data for this period. Try expanding the date range.</p>;

  const topPaged = data.topCustomers.slice(tablePage * PAGE_SIZE, (tablePage + 1) * PAGE_SIZE);
  const topTotalPages = Math.ceil(data.topCustomers.length / PAGE_SIZE);
  const atRiskPaged = data.atRiskCustomers.slice(atRiskPage * PAGE_SIZE, (atRiskPage + 1) * PAGE_SIZE);
  const atRiskTotalPages = Math.ceil(data.atRiskCustomers.length / PAGE_SIZE);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { icon: Users, label: "Total Customers", value: data.totalCustomers.toLocaleString(), color: "text-accent" },
          { icon: UserPlus, label: "New Customers", value: data.newClients.toLocaleString(), color: "text-accent" },
          { icon: Repeat, label: "Returning Customers", value: data.returningCustomers.toLocaleString(), color: "text-accent" },
          { icon: UserX, label: "Inactive (90+ days)", value: data.inactiveCustomers.toLocaleString(), color: "text-destructive" },
          { icon: DollarSign, label: "Avg CLV", value: fmtCurrency(data.avgLTV), color: "text-accent" },
          { icon: BarChart3, label: "Avg Bookings/Customer", value: String(data.avgBookingsPerCustomer), color: "text-accent" },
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* New vs Returning Over Time */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">New vs Returning Bookings</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.newVsReturningOverTime}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                  <Legend />
                  <Bar dataKey="new" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} animationDuration={400} name="New" />
                  <Bar dataKey="returning" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} animationDuration={400} name="Returning" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* LTV Distribution */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Customer Lifetime Value Distribution</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.ltvDistribution}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="count" fill="hsl(var(--chart-3))" radius={[4, 4, 0, 0]} animationDuration={400} name="Customers" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Customer Acquisition Over Time */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Customer Acquisition Over Time</CardTitle></CardHeader>
        <CardContent>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.acquisitionOverTime}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                <Legend />
                <Area yAxisId="left" type="monotone" dataKey="cumulative" fill="hsl(var(--chart-1) / 0.2)" stroke="hsl(var(--chart-1))" animationDuration={400} name="Total Customers" />
                <Bar yAxisId="right" dataKey="new" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} animationDuration={400} name="New Customers" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Top Customers Table */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Top Customers by Revenue</CardTitle></CardHeader>
        <CardContent>
          {data.topCustomers.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No data</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-muted-foreground">
                    <th className="text-left py-2 font-medium">Customer</th>
                    <th className="text-left py-2 font-medium">Since</th>
                    <th className="text-right py-2 font-medium">Bookings</th>
                    <th className="text-right py-2 font-medium">Total Spent</th>
                    <th className="text-right py-2 font-medium">Avg Value</th>
                    <th className="text-left py-2 font-medium">Last Booking</th>
                    <th className="text-center py-2 font-medium">Pricing</th>
                  </tr></thead>
                  <tbody>
                    {topPaged.map((c) => (
                      <tr key={c.clientId} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                        <td className="py-2 font-medium">{c.name}</td>
                        <td className="py-2 text-muted-foreground">{c.since ? format(new Date(c.since), "MMM dd, yyyy") : "—"}</td>
                        <td className="py-2 text-right">{c.bookings}</td>
                        <td className="py-2 text-right">{fmtCurrency(c.totalSpent)}</td>
                        <td className="py-2 text-right">{fmtCurrency(c.avgValue)}</td>
                        <td className="py-2 text-muted-foreground">{c.lastBooking ? format(new Date(c.lastBooking), "MMM dd, yyyy") : "—"}</td>
                        <td className="py-2 text-center">{c.hasExceptions && <Badge variant="secondary" className="gap-1"><Tag className="h-3 w-3" />Special</Badge>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {topTotalPages > 1 && (
                <div className="flex items-center justify-between mt-3 text-sm text-muted-foreground">
                  <span>Showing {tablePage * PAGE_SIZE + 1}–{Math.min((tablePage + 1) * PAGE_SIZE, data.topCustomers.length)} of {data.topCustomers.length}</span>
                  <div className="flex gap-2">
                    <button onClick={() => setTablePage(p => Math.max(0, p - 1))} disabled={tablePage === 0} className="px-2 py-1 rounded border border-border disabled:opacity-50 hover:bg-muted transition-colors">Prev</button>
                    <button onClick={() => setTablePage(p => Math.min(topTotalPages - 1, p + 1))} disabled={tablePage >= topTotalPages - 1} className="px-2 py-1 rounded border border-border disabled:opacity-50 hover:bg-muted transition-colors">Next</button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* At-Risk Customers */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            At-Risk Customers
          </CardTitle>
          <p className="text-xs text-muted-foreground">These customers booked regularly but haven't booked in 60+ days. They may need re-engagement.</p>
        </CardHeader>
        <CardContent>
          {data.atRiskCustomers.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No at-risk customers found. Great retention!</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-muted-foreground">
                    <th className="text-left py-2 font-medium">Customer</th>
                    <th className="text-left py-2 font-medium">Last Booking</th>
                    <th className="text-right py-2 font-medium">Days Since</th>
                    <th className="text-right py-2 font-medium">Historical Spend</th>
                  </tr></thead>
                  <tbody>
                    {atRiskPaged.map((c) => (
                      <tr key={c.clientId} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                        <td className="py-2 font-medium">{c.name}</td>
                        <td className="py-2 text-muted-foreground">{c.lastBooking ? format(new Date(c.lastBooking), "MMM dd, yyyy") : "—"}</td>
                        <td className="py-2 text-right">
                          <span className={c.daysSince >= 90 ? "text-destructive font-medium" : "text-amber-500 font-medium"}>{c.daysSince}</span>
                        </td>
                        <td className="py-2 text-right">{fmtCurrency(c.historicalSpend)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {atRiskTotalPages > 1 && (
                <div className="flex items-center justify-between mt-3 text-sm text-muted-foreground">
                  <span>Showing {atRiskPage * PAGE_SIZE + 1}–{Math.min((atRiskPage + 1) * PAGE_SIZE, data.atRiskCustomers.length)} of {data.atRiskCustomers.length}</span>
                  <div className="flex gap-2">
                    <button onClick={() => setAtRiskPage(p => Math.max(0, p - 1))} disabled={atRiskPage === 0} className="px-2 py-1 rounded border border-border disabled:opacity-50 hover:bg-muted transition-colors">Prev</button>
                    <button onClick={() => setAtRiskPage(p => Math.min(atRiskTotalPages - 1, p + 1))} disabled={atRiskPage >= atRiskTotalPages - 1} className="px-2 py-1 rounded border border-border disabled:opacity-50 hover:bg-muted transition-colors">Next</button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
