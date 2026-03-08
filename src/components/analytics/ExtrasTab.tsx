import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAnalyticsContext } from "@/contexts/AnalyticsContext";
import { useExtrasAnalytics } from "@/hooks/use-analytics";
import { useCurrency } from "@/hooks/use-currency";
import { generateCsvString, downloadCsv } from "@/lib/export/csv-utils";
import { format } from "date-fns";
import { Package, DollarSign, Percent, TrendingUp, Star, Gift, LucideIcon } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  AreaChart, Area, Legend,
} from "recharts";
import { cn } from "@/lib/utils";
import type { DynamicRecord } from "@/types/database";

const COLORS = ["hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))", "hsl(var(--chart-4))", "hsl(var(--chart-5))"];

interface ExtraPerformance {
  id: string;
  name: string;
  count: number;
  revenue: number;
  attachRate: number;
  avgPerBooking: number;
  timesWaived: number;
  valueWaived: number;
  revenueWithoutExceptions: number;
  customersWithException: number;
}

interface KpiItem {
  icon: LucideIcon;
  label: string;
  value: string;
  sub?: string;
}

function attachRateColor(val: number) {
  if (val >= 50) return "text-green-600 dark:text-green-400";
  if (val >= 20) return "text-amber-600 dark:text-amber-400";
  return "text-red-600 dark:text-red-400";
}

function heatmapBg(val: number) {
  if (val >= 60) return "bg-green-500/20 text-green-700 dark:text-green-300";
  if (val >= 30) return "bg-amber-500/20 text-amber-700 dark:text-amber-300";
  if (val > 0) return "bg-red-500/20 text-red-700 dark:text-red-300";
  return "bg-muted/30 text-muted-foreground";
}

export function ExtrasTab() {
  const { dateRange, effectiveGranularity, setExportFn } = useAnalyticsContext();
  const { data, isLoading } = useExtrasAnalytics(dateRange, effectiveGranularity);
  const { format: fmtCurrency } = useCurrency();
  const [showCount, setShowCount] = useState(false);

  useEffect(() => {
    if (!data) { setExportFn(null); return; }
    setExportFn(() => {
      const headers = ["Extra", "Times Added", "Attach Rate %", "Revenue", "Avg Per Booking", "Times Waived", "Value Waived"];
      const rows = data.extras.map((e: ExtraPerformance) => [
        e.name, String(e.count), String(e.attachRate), String(e.revenue),
        String(e.avgPerBooking), String(e.timesWaived), String(e.valueWaived),
      ]);
      downloadCsv(generateCsvString(headers, rows), `extras-${format(dateRange.from, "yyyy-MM-dd")}.csv`);
    });
    return () => setExportFn(null);
  }, [data, dateRange]);

  if (isLoading) return <div className="space-y-6">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>;
  if (!data || data.extras.length === 0) return <p className="text-center text-muted-foreground py-20">No extras data for this period. Try expanding the date range.</p>;

  const kpiCards: KpiItem[] = [
    { icon: DollarSign, label: "Total Extras Revenue", value: fmtCurrency(data.totalRevenue) },
    { icon: Star, label: "Most Popular Extra", value: data.mostPopular?.name || "N/A", sub: data.mostPopular ? `${data.mostPopular.count} times` : undefined },
    { icon: TrendingUp, label: "Highest Revenue Extra", value: data.highestRevenue?.name || "N/A", sub: data.highestRevenue ? fmtCurrency(data.highestRevenue.revenue) : undefined },
    { icon: Percent, label: "Extras Attach Rate", value: `${data.attachRate}%` },
    { icon: Package, label: "Avg Extras Per Booking", value: String(data.avgExtrasPerBooking) },
    { icon: Gift, label: "Total Waived Value", value: fmtCurrency(data.totalWaivedValue) },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpiCards.map(({ icon: Icon, label, value, sub }) => (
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

      {/* Extras Revenue Over Time — Stacked Area */}
      <Card>
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-base">Extras Revenue Over Time</CardTitle>
          <button
            onClick={() => setShowCount(!showCount)}
            className="text-xs px-2 py-1 rounded border border-border hover:bg-muted transition-colors"
          >
            {showCount ? "Show Revenue" : "Show Count"}
          </button>
        </CardHeader>
        <CardContent>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.extras.slice(0, 5).map((e: ExtraPerformance) => ({ name: e.name, revenue: e.revenue, count: e.count }))}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                  formatter={(v: number) => [showCount ? v : fmtCurrency(v)]} />
                <Area type="monotone" dataKey={showCount ? "count" : "revenue"} fill="hsl(var(--chart-1))" stroke="hsl(var(--chart-1))" fillOpacity={0.3} animationDuration={400} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Extras Performance Table */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Extras Performance</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-muted-foreground">
                <th className="text-left py-2 font-medium">Extra</th>
                <th className="text-right py-2 font-medium">Times Added</th>
                <th className="text-right py-2 font-medium">Attach Rate</th>
                <th className="text-right py-2 font-medium">Total Revenue</th>
                <th className="text-right py-2 font-medium">Avg/Booking</th>
                <th className="text-right py-2 font-medium">Times Waived</th>
                <th className="text-right py-2 font-medium">Value Waived</th>
              </tr></thead>
              <tbody>
                {data.extras.map((e: ExtraPerformance) => (
                  <tr key={e.id} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                    <td className="py-2 font-medium">{e.name}</td>
                    <td className="py-2 text-right">{e.count}</td>
                    <td className={cn("py-2 text-right font-medium", attachRateColor(e.attachRate))}>{e.attachRate}%</td>
                    <td className="py-2 text-right">{fmtCurrency(e.revenue)}</td>
                    <td className="py-2 text-right">{e.avgPerBooking}</td>
                    <td className="py-2 text-right">{e.timesWaived}</td>
                    <td className="py-2 text-right text-red-600 dark:text-red-400">{e.valueWaived > 0 ? fmtCurrency(e.valueWaived) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Attach Rate by Vehicle Category — Heatmap Table */}
      {data.categoryHeatmap.length > 0 && data.extras.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Attach Rate by Vehicle Category</CardTitle></CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground mb-3">Shows which extras resonate with which vehicle type (% of bookings).</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-muted-foreground">
                  <th className="text-left py-2 font-medium">Category</th>
                  {data.extras.slice(0, 8).map((e: ExtraPerformance) => (
                    <th key={e.id} className="text-center py-2 font-medium text-xs px-1">{e.name}</th>
                  ))}
                </tr></thead>
                <tbody>
                  {data.categoryHeatmap.map((row: DynamicRecord) => (
                    <tr key={row.category as string} className="border-b last:border-0">
                      <td className="py-2 font-medium">{row.category as string}</td>
                      {data.extras.slice(0, 8).map((e: ExtraPerformance) => {
                        const val = (row[e.name] as number) || 0;
                        return (
                          <td key={e.id} className={cn("py-2 text-center text-xs font-medium rounded-sm", heatmapBg(val))}>
                            {val}%
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Exceptions Impact Table */}
      {data.exceptionsImpact.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Customer Exceptions Impact</CardTitle></CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground mb-3">Financial impact of special pricing rules per extra.</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-muted-foreground">
                  <th className="text-left py-2 font-medium">Extra</th>
                  <th className="text-right py-2 font-medium">Customers w/ Exception</th>
                  <th className="text-right py-2 font-medium">Times Waived</th>
                  <th className="text-right py-2 font-medium">Revenue Waived</th>
                  <th className="text-right py-2 font-medium">Revenue w/o Exceptions</th>
                </tr></thead>
                <tbody>
                  {data.exceptionsImpact.map((e: ExtraPerformance) => (
                    <tr key={e.id} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                      <td className="py-2 font-medium">{e.name}</td>
                      <td className="py-2 text-right">{e.customersWithException}</td>
                      <td className="py-2 text-right">{e.timesWaived}</td>
                      <td className="py-2 text-right text-red-600 dark:text-red-400">{fmtCurrency(e.valueWaived)}</td>
                      <td className="py-2 text-right">{fmtCurrency(e.revenueWithoutExceptions)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
