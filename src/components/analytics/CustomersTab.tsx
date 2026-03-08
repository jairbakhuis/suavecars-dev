import { useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAnalyticsContext } from "@/contexts/AnalyticsContext";
import { useCustomerAnalytics } from "@/hooks/use-analytics";
import { useCurrency } from "@/hooks/use-currency";
import { generateCsvString, downloadCsv } from "@/lib/export/csv-utils";
import { format } from "date-fns";
import { UserPlus, Users, Repeat } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";

export function CustomersTab() {
  const { dateRange, setExportFn } = useAnalyticsContext();
  const { data, isLoading } = useCustomerAnalytics(dateRange);
  const { format: fmtCurrency } = useCurrency();

  useEffect(() => {
    if (!data) { setExportFn(null); return; }
    setExportFn(() => {
      const headers = ["Customer", "Bookings", "Total Spent", "Avg Value"];
      const rows = data.topCustomers.map((c) => [c.name, String(c.bookings), String(c.totalSpent), String(c.avgValue.toFixed(2))]);
      downloadCsv(generateCsvString(headers, rows), `customers-${format(dateRange.from, "yyyy-MM-dd")}.csv`);
    });
    return () => setExportFn(null);
  }, [data, dateRange]);

  if (isLoading) return <div className="space-y-6">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>;
  if (!data) return <p className="text-center text-muted-foreground py-20">No data for this period.</p>;

  const newVsReturning = [
    { segment: "New", count: data.newBookings },
    { segment: "Returning", count: data.returningBookings },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="rounded-lg bg-accent/10 p-2"><UserPlus className="h-5 w-5 text-accent" /></div>
          <div><p className="text-xs text-muted-foreground">New Customers</p><p className="text-xl font-bold">{data.newClients}</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="rounded-lg bg-accent/10 p-2"><Users className="h-5 w-5 text-accent" /></div>
          <div><p className="text-xs text-muted-foreground">Unique Customers</p><p className="text-xl font-bold">{data.uniqueCustomers}</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="rounded-lg bg-accent/10 p-2"><Repeat className="h-5 w-5 text-accent" /></div>
          <div><p className="text-xs text-muted-foreground">Returning Bookings</p><p className="text-xl font-bold">{data.returningBookings}</p></div>
        </CardContent></Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* New vs Returning */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">New vs Returning Bookings</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={newVsReturning} cx="50%" cy="50%" outerRadius={80} dataKey="count" nameKey="segment" animationDuration={400}
                    label={({ segment, count }) => `${segment}: ${count}`} labelLine={false}>
                    <Cell fill="hsl(var(--chart-1))" />
                    <Cell fill="hsl(var(--chart-2))" />
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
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
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-muted-foreground">
                    <th className="text-left py-2 font-medium">Customer</th>
                    <th className="text-right py-2 font-medium">Bookings</th>
                    <th className="text-right py-2 font-medium">Total</th>
                    <th className="text-right py-2 font-medium">Avg</th>
                  </tr></thead>
                  <tbody>
                    {data.topCustomers.map((c) => (
                      <tr key={c.clientId} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                        <td className="py-2 font-medium">{c.name}</td>
                        <td className="py-2 text-right">{c.bookings}</td>
                        <td className="py-2 text-right">{fmtCurrency(c.totalSpent)}</td>
                        <td className="py-2 text-right">{fmtCurrency(c.avgValue)}</td>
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
