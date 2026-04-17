import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Globe, MapPin, Users, Trophy } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { useAnalyticsContext } from "@/contexts/AnalyticsContext";
import { useGeographyAnalytics } from "@/hooks/use-geography-analytics";
import { useCurrency } from "@/hooks/use-currency";
import { generateCsvString, downloadCsv } from "@/lib/export/csv-utils";
import { format } from "date-fns";

const PAGE_SIZE = 25;

export function GeographyTab() {
  const { dateRange, setExportFn } = useAnalyticsContext();
  const { data, isLoading } = useGeographyAnalytics(dateRange);
  const { format: fmtCurrency } = useCurrency();
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (!data) { setExportFn(null); return; }
    setExportFn(() => {
      const headers = ["Country", "Customers", "Reservations", "Revenue", "Avg Booking Value"];
      const rows = data.rows.map((r) => [
        r.country, String(r.customers), String(r.reservations),
        r.revenue.toFixed(2), r.avgBookingValue.toFixed(2),
      ]);
      downloadCsv(generateCsvString(headers, rows), `geography-${format(dateRange.from, "yyyy-MM-dd")}.csv`);
    });
    return () => setExportFn(null);
  }, [data, dateRange, setExportFn]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
        </div>
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  if (!data || data.rows.length === 0) {
    return (
      <p className="text-center text-muted-foreground py-20">
        No country data available. Add country information to client profiles to see geography analytics.
      </p>
    );
  }

  const kpis = [
    { icon: Globe, label: "Countries", value: data.totalCountries.toLocaleString() },
    { icon: Users, label: "Customers w/ Country", value: data.totalCustomersWithCountry.toLocaleString(),
      sub: data.totalCustomersUnknown ? `${data.totalCustomersUnknown} unknown` : undefined },
    { icon: Trophy, label: "Top Country", value: data.topCountry ?? "—",
      sub: data.topCountry ? `${data.topCountryShare.toFixed(1)}% of customers` : undefined },
    { icon: MapPin, label: "Total Bookings", value: data.rows.reduce((s, r) => s + r.reservations, 0).toLocaleString() },
  ];

  const chartData = data.rows.slice(0, 10).map((r) => ({
    country: r.country, revenue: Number(r.revenue.toFixed(2)),
  }));

  const pagedRows = data.rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const totalPages = Math.ceil(data.rows.length / PAGE_SIZE);

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {kpis.map((k) => (
          <Card key={k.label}>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="rounded-lg bg-accent/10 p-2 shrink-0">
                <k.icon className="h-5 w-5 text-accent" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground truncate">{k.label}</p>
                <p className="text-lg font-bold tracking-tight truncate">{k.value}</p>
                {k.sub && <p className="text-xs text-muted-foreground/70 truncate">{k.sub}</p>}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Top countries by revenue */}
      <Card>
        <CardHeader>
          <CardTitle>Top 10 Countries by Revenue</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={Math.max(300, chartData.length * 36)}>
            <BarChart data={chartData} layout="vertical" margin={{ left: 24, right: 24 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis type="number" stroke="hsl(var(--muted-foreground))"
                tickFormatter={(v) => fmtCurrency(v)} />
              <YAxis dataKey="country" type="category" width={120} stroke="hsl(var(--muted-foreground))" />
              <Tooltip
                contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
                formatter={(v: number) => fmtCurrency(v)}
              />
              <Bar dataKey="revenue" fill="hsl(var(--chart-1))" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Country breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>Country Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Country</TableHead>
                  <TableHead className="text-right">Customers</TableHead>
                  <TableHead className="text-right">Reservations</TableHead>
                  <TableHead className="text-right">Revenue</TableHead>
                  <TableHead className="text-right">Avg Booking</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedRows.map((r) => (
                  <TableRow key={r.country}>
                    <TableCell className="font-medium">{r.country}</TableCell>
                    <TableCell className="text-right">{r.customers}</TableCell>
                    <TableCell className="text-right">{r.reservations}</TableCell>
                    <TableCell className="text-right font-semibold">{fmtCurrency(r.revenue)}</TableCell>
                    <TableCell className="text-right">{fmtCurrency(r.avgBookingValue)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <p className="text-sm text-muted-foreground">Page {page + 1} of {totalPages}</p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
