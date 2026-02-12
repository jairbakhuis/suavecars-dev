import { useState } from "react";
import { PlatformLayout } from "@/components/platform/PlatformLayout";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { CreateTenantDialog } from "@/components/platform/CreateTenantDialog";
import { useTenantWithVehicleCount, useDeleteTenant } from "@/hooks/use-tenants";
import { Plus, Building2, Globe, Trash2 } from "lucide-react";
import { format } from "date-fns";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export default function TenantManagement() {
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const { data: tenants = [], isLoading } = useTenantWithVehicleCount();
  const deleteTenant = useDeleteTenant();

  const getStatusVariant = (status: string) => {
    switch (status) {
      case "active": return "available" as const;
      case "trial": return "reserved" as const;
      case "suspended": return "maintenance" as const;
      case "cancelled": return "rented" as const;
      default: return "reserved" as const;
    }
  };

  return (
    <PlatformLayout>
      <PageHeader
        title="Tenant Management"
        description="Manage rental businesses on the platform"
      >
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" /> Add Tenant
        </Button>
      </PageHeader>

      <div className="rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b text-left text-sm text-muted-foreground">
                <th className="p-4 font-medium">Tenant</th>
                <th className="p-4 font-medium">Slug</th>
                <th className="p-4 font-medium">Domain</th>
                <th className="p-4 font-medium">Vehicles</th>
                <th className="p-4 font-medium">Status</th>
                <th className="p-4 font-medium">Created</th>
                <th className="p-4 font-medium w-16"></th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">Loading...</td></tr>
              ) : tenants.length === 0 ? (
                <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">No tenants yet</td></tr>
              ) : (
                tenants.map((t) => (
                  <tr key={t.id} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                          <Building2 className="h-4 w-4 text-primary" />
                        </div>
                        <span className="font-medium">{t.name}</span>
                      </div>
                    </td>
                    <td className="p-4 text-sm text-muted-foreground">/t/{t.slug}</td>
                    <td className="p-4 text-sm">
                      {t.custom_domain ? (
                        <span className="flex items-center gap-1"><Globe className="h-3 w-3" />{t.custom_domain}</span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="p-4 text-sm font-medium">{t.vehicle_count}</td>
                    <td className="p-4">
                      <StatusBadge variant={getStatusVariant(t.subscription_status)}>
                        {t.subscription_status}
                      </StatusBadge>
                    </td>
                    <td className="p-4 text-sm text-muted-foreground">
                      {format(new Date(t.created_at), "MMM d, yyyy")}
                    </td>
                    <td className="p-4">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget({ id: t.id, name: t.name })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CreateTenantDialog open={createOpen} onOpenChange={setCreateOpen} />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Tenant</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteTarget?.name}</strong>? This will permanently remove the tenant and all associated data. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deleteTarget) {
                  deleteTenant.mutate(deleteTarget.id);
                  setDeleteTarget(null);
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PlatformLayout>
  );
}
