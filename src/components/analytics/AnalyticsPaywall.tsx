import { useState, useEffect } from "react";
import {
  DollarSign, CalendarCheck, Activity, Gauge, TrendingUp, UserPlus,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar,
} from "recharts";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { toast } from "sonner";

const dummyRevenue = [
  { date: "Jan", revenue: 4200, bookings: 12 },
  { date: "Feb", revenue: 5800, bookings: 18 },
  { date: "Mar", revenue: 7100, bookings: 22 },
  { date: "Apr", revenue: 6300, bookings: 19 },
  { date: "May", revenue: 8400, bookings: 26 },
  { date: "Jun", revenue: 9200, bookings: 30 },
];

const dummyStatuses = [
  { status: "confirmed", count: 14 },
  { status: "completed", count: 28 },
  { status: "pending", count: 6 },
  { status: "cancelled", count: 3 },
];

const dummyVehicles = [
  { name: "Toyota Corolla", bookings: 18 },
  { name: "Honda Civic", bookings: 14 },
  { name: "BMW 3 Series", bookings: 11 },
  { name: "Mercedes C200", bookings: 9 },
  { name: "VW Golf", bookings: 7 },
];

const STATUS_COLORS: Record<string, string> = {
  confirmed: "hsl(var(--chart-1))",
  completed: "hsl(var(--chart-2))",
  pending: "hsl(var(--chart-3))",
  cancelled: "hsl(var(--chart-5))",
};

const kpis = [
  { label: "Total Revenue", value: "$38,200", icon: DollarSign },
  { label: "Total Bookings", value: "127", icon: CalendarCheck },
  { label: "Active Rentals", value: "8", icon: Activity },
  { label: "Fleet Utilization", value: "72.4%", icon: Gauge },
  { label: "Avg Booking Value", value: "$301", icon: TrendingUp },
  { label: "New Customers", value: "34", icon: UserPlus },
];

export function AnalyticsPaywall() {
  const [dialogOpen, setDialogOpen] = useState(true);
  const [sending, setSending] = useState(false);
  const { tenantName, tenantSlug } = useTenant();

  // Always show dialog when component mounts
  useEffect(() => {
    setDialogOpen(true);
  }, []);

  const handleInterested = async () => {
    setSending(true);
    try {
      await supabase.functions.invoke("send-support-email", {
        body: {
          subject: `Analytics Interest — ${tenantName || tenantSlug || "Unknown tenant"}`,
          message: `Tenant "${tenantName}" (slug: ${tenantSlug}) has expressed interest in enabling the Analytics add-on.`,
          userEmail: "noreply@suavecars.com",
        },
      });
      toast.success("Thanks for your interest! We'll be in touch soon.");
      setDialogOpen(false);
    } catch {
      toast.error("Something went wrong. Please try again later.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="relative">
      {/* Info dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-primary" />
              Analytics Preview
            </DialogTitle>
            <DialogDescription>
              The data shown on this page is <strong>demo data</strong> to give you a preview of what the Analytics add-on offers. Enable it to see real insights into your revenue, fleet, bookings, and more.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3 pt-2">
            <Button onClick={handleInterested} disabled={sending}>
              {sending ? "Sending…" : "I'm interested"}
            </Button>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Just browsing
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Blurred dummy content */}
      <div className="filter blur-[3px] pointer-events-none select-none opacity-70 space-y-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {kpis.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <Card key={kpi.label}>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-medium text-muted-foreground">{kpi.label}</p>
                    <div className="rounded-lg bg-accent/10 p-1.5">
                      <Icon className="h-4 w-4 text-accent" />
                    </div>
                  </div>
                  <p className="text-xl font-bold tracking-tight">{kpi.value}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Charts row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Revenue Over Time</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dummyRevenue}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="revenue" stroke="hsl(var(--chart-1))" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="bookings" stroke="hsl(var(--chart-3))" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Bookings by Status</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-72 flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={dummyStatuses}
                      cx="50%" cy="50%"
                      innerRadius={55} outerRadius={85}
                      dataKey="count" nameKey="status"
                    >
                      {dummyStatuses.map((entry) => (
                        <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || "hsl(var(--muted))"} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Bottom row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Top 5 Vehicles</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dummyVehicles} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={120} />
                    <Bar dataKey="bookings" fill="hsl(var(--chart-1))" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Top 5 Customers</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="text-left py-2 font-medium">Customer</th>
                      <th className="text-right py-2 font-medium">Bookings</th>
                      <th className="text-right py-2 font-medium">Total Spent</th>
                    </tr>
                  </thead>
                  <tbody>
                    {["John D.", "Maria S.", "Carlos R.", "Emma W.", "David L."].map((name, i) => (
                      <tr key={name} className="border-b last:border-0">
                        <td className="py-2 font-medium">{name}</td>
                        <td className="py-2 text-right">{[12, 9, 8, 7, 6][i]}</td>
                        <td className="py-2 text-right">${[3600, 2700, 2400, 2100, 1800][i]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Overlay CTA */}
      <div className="absolute inset-0 flex items-center justify-center z-10">
        <div className="bg-card/95 backdrop-blur-sm border rounded-2xl p-8 shadow-xl max-w-md text-center space-y-4">
          <div className="mx-auto rounded-full bg-primary/10 p-4 w-fit">
            <TrendingUp className="h-8 w-8 text-primary" />
          </div>
          <h3 className="text-xl font-bold">Unlock Analytics</h3>
          <p className="text-sm text-muted-foreground">
            Get detailed insights into your revenue, fleet utilization, customer behavior, bookings, extras, and coupons — all in real time.
          </p>
          <p className="text-sm text-muted-foreground">
            This page shows demo data. Contact your platform administrator to enable analytics for your account.
          </p>
          <Button onClick={() => setDialogOpen(true)} variant="default" size="sm">
            I'm interested
          </Button>
        </div>
      </div>
    </div>
  );
}
