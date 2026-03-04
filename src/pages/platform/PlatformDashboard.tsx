import { PlatformLayout } from "@/components/platform/PlatformLayout";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Building2, Car, Receipt, DollarSign } from "lucide-react";
import { useTenantWithVehicleCount } from "@/hooks/use-tenants";
import { usePlatformInvoices } from "@/hooks/use-platform-invoices";

export default function PlatformDashboard() {
  const { data: tenants = [] } = useTenantWithVehicleCount();
  const { data: invoices = [] } = usePlatformInvoices();

  const nonDemoTenants = tenants.filter((t) => t.subscription_status !== "demo");
  const totalVehicles = nonDemoTenants.reduce((sum, t) => sum + (t.vehicle_count || 0), 0);
  const activetenants = tenants.filter((t) => t.subscription_status === "active" || t.subscription_status === "trial").length;
  const totalRevenue = invoices
    .filter((i) => i.payment_status === "paid")
    .reduce((sum, i) => sum + i.total_amount, 0);
  const pendingRevenue = invoices
    .filter((i) => i.payment_status === "pending")
    .reduce((sum, i) => sum + i.total_amount, 0);

  return (
    <PlatformLayout>
      <PageHeader
        title="Platform Dashboard"
        description="Overview of your car rental SaaS platform"
      />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 mb-8">
        <StatCard
          title="Total Tenants"
          value={tenants.length}
          subtitle={`${activetenants} active`}
          icon={Building2}
        />
        <StatCard
          title="Total Vehicles"
          value={totalVehicles}
          subtitle="Across all tenants"
          icon={Car}
        />
        <StatCard
          title="Revenue"
          value={`$${totalRevenue.toFixed(2)}`}
          subtitle="From paid invoices"
          icon={DollarSign}
        />
        <StatCard
          title="Pending"
          value={`$${pendingRevenue.toFixed(2)}`}
          subtitle="Unpaid invoices"
          icon={Receipt}
        />
      </div>

      {/* Recent tenants */}
      <div className="rounded-xl border bg-card p-6">
        <h3 className="text-lg font-semibold mb-4">Recent Tenants</h3>
        {tenants.length === 0 ? (
          <p className="text-muted-foreground text-sm">No tenants yet. Create your first tenant to get started.</p>
        ) : (
          <div className="space-y-3">
            {tenants.slice(0, 5).map((t) => (
              <div key={t.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                <div>
                  <p className="font-medium">{t.name}</p>
                  <p className="text-sm text-muted-foreground">/{t.slug}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium">{t.vehicle_count} vehicles</p>
                  <p className="text-xs text-muted-foreground capitalize">{t.subscription_status}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PlatformLayout>
  );
}
