import { useState } from "react";
import { PlatformLayout } from "@/components/platform/PlatformLayout";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { CreateTenantDialog } from "@/components/platform/CreateTenantDialog";
import { TenantDetailsDialog } from "@/components/platform/TenantDetailsDialog";
import { useTenantWithVehicleCount, useDeleteTenant, useUpdateTenant } from "@/hooks/use-tenants";
import { Plus, Building2, Globe, Trash2, Pencil, Check, X, LogIn, Info, FileText, Download, AlertTriangle, Clock } from "lucide-react";
import { addDays, differenceInDays, format, isPast } from "date-fns";
import { useNavigate } from "react-router-dom";
import { useAllTenantAgreements, getAgreementSignedUrl } from "@/hooks/use-tenant-agreement";
import type { TenantAgreement } from "@/hooks/use-tenant-agreement";
import { toast } from "sonner";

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

type SubscriptionStatus = "active" | "trial" | "demo" | "suspended" | "cancelled";

export default function TenantManagement() {
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [detailsTenant, setDetailsTenant] = useState<any | null>(null);
  const [editingDomainId, setEditingDomainId] = useState<string | null>(null);
  const [editingDomainValue, setEditingDomainValue] = useState("");
  const [trialTarget, setTrialTarget] = useState<{ id: string; name: string } | null>(null);
  const [trialDays, setTrialDays] = useState("14");
  const { data: tenants = [], isLoading } = useTenantWithVehicleCount();
  const deleteTenant = useDeleteTenant();
  const updateTenant = useUpdateTenant();
  const navigate = useNavigate();
  const tenantIds = tenants.map((t) => t.id);
  const { data: agreements = [] } = useAllTenantAgreements(tenantIds);
  const agreementMap = new Map(agreements.map((a) => [a.tenant_id, a]));

  const handleDownloadAgreement = async (agreement: TenantAgreement) => {
    if (!agreement.signature_url) return;
    try {
      const url = await getAgreementSignedUrl(agreement.signature_url);
      window.open(url, "_blank");
    } catch {
      // silently fail
    }
  };

  const getStatusVariant = (status: string) => {
    switch (status) {
      case "active": return "available" as const;
      case "trial": return "reserved" as const;
      case "demo": return "reserved" as const;
      case "suspended": return "maintenance" as const;
      case "cancelled": return "rented" as const;
      default: return "reserved" as const;
    }
  };

  const handleEnterTenant = (slug: string) => {
    navigate(`/${slug}/admin`);
  };

  const handleCurrencyChange = (id: string, currency: string) => {
    updateTenant.mutate({ id, billing_currency: currency as "USD" | "XCG" });
  };

  const handleStatusChange = (tenantId: string, tenantName: string, status: SubscriptionStatus) => {
    if (status === "trial") {
      // Always prompt for trial days, even if already on trial
      setTrialTarget({ id: tenantId, name: tenantName });
      setTrialDays("14");
      return;
    }

    updateTenant.mutate({ id: tenantId, subscription_status: status });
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
                <th className="p-4 font-medium">Currency</th>
                <th className="p-4 font-medium">Status</th>
                <th className="p-4 font-medium">Trial</th>
                <th className="p-4 font-medium">Agreement</th>
                <th className="p-4 font-medium">Created</th>
                <th className="p-4 font-medium w-24"></th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={10} className="p-8 text-center text-muted-foreground">Loading...</td></tr>
              ) : tenants.length === 0 ? (
                <tr><td colSpan={10} className="p-8 text-center text-muted-foreground">No tenants yet</td></tr>
              ) : (
                tenants.map((t) => (
                  <tr key={t.id} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="p-4">
                      <div
                        className="flex items-center gap-3 cursor-pointer group"
                        onClick={() => setDetailsTenant(t)}
                      >
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                          <Building2 className="h-4 w-4 text-primary" />
                        </div>
                        <span className="font-medium group-hover:text-primary transition-colors">{t.name}</span>
                      </div>
                    </td>
                    <td className="p-4 text-sm text-muted-foreground">/{t.slug}</td>
                    <td className="p-4 text-sm">
                      {editingDomainId === t.id ? (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1">
                            <Input
                              value={editingDomainValue}
                              onChange={(e) => setEditingDomainValue(e.target.value)}
                              placeholder="example.com"
                              className="h-8 w-44 text-sm"
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  updateTenant.mutate({ id: t.id, custom_domain: editingDomainValue.trim() || null });
                                  setEditingDomainId(null);
                                } else if (e.key === "Escape") {
                                  setEditingDomainId(null);
                                }
                              }}
                            />
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-green-600"
                              onClick={() => {
                                updateTenant.mutate({ id: t.id, custom_domain: editingDomainValue.trim() || null });
                                setEditingDomainId(null);
                              }}
                            >
                              <Check className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => setEditingDomainId(null)}
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                          <p className="text-[11px] text-muted-foreground">A record → 185.158.133.1</p>
                        </div>
                      ) : (
                        <span
                          className="flex items-center gap-1 cursor-pointer group"
                          onClick={() => {
                            setEditingDomainId(t.id);
                            setEditingDomainValue(t.custom_domain || "");
                          }}
                        >
                          {t.custom_domain ? (
                            <>
                              <Globe className="h-3 w-3" />
                              {t.custom_domain}
                            </>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                          <Pencil className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-sm font-medium">{t.vehicle_count}</td>
                    <td className="p-4 text-sm">
                      <Select
                        value={(t as any).billing_currency || "USD"}
                        onValueChange={(val) => handleCurrencyChange(t.id, val)}
                      >
                        <SelectTrigger className="h-8 w-20 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="USD">USD</SelectItem>
                          <SelectItem value="XCG">XCG</SelectItem>
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="p-4">
                      <Select
                        value={t.subscription_status}
                        onValueChange={(val) => handleStatusChange(t.id, t.name, val as SubscriptionStatus)}
                        key={`status-${t.id}-${t.subscription_status}`}
                      >
                        <SelectTrigger className="h-8 w-28 text-xs">
                          <SelectValue>
                            <StatusBadge variant={getStatusVariant(t.subscription_status)}>
                              {t.subscription_status === "suspended"
                                ? "Blocked"
                                : t.subscription_status === "demo"
                                  ? "Demo"
                                  : t.subscription_status.charAt(0).toUpperCase() + t.subscription_status.slice(1)}
                            </StatusBadge>
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="trial">
                            <span className="flex items-center gap-2">
                              <span className="h-2 w-2 rounded-full bg-status-reserved inline-block" />
                              Trial
                            </span>
                          </SelectItem>
                          <SelectItem value="active">
                            <span className="flex items-center gap-2">
                              <span className="h-2 w-2 rounded-full bg-status-available inline-block" />
                              Active
                            </span>
                          </SelectItem>
                          <SelectItem value="demo">
                            <span className="flex items-center gap-2">
                              <span className="h-2 w-2 rounded-full bg-status-reserved inline-block" />
                              Demo
                            </span>
                          </SelectItem>
                          <SelectItem value="suspended">
                            <span className="flex items-center gap-2">
                              <span className="h-2 w-2 rounded-full bg-destructive inline-block" />
                              Blocked
                            </span>
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="p-4">
                      {t.subscription_status === "trial" && (t as any).trial_ends_at ? (() => {
                        const trialEnd = new Date((t as any).trial_ends_at);
                        const daysLeft = differenceInDays(trialEnd, new Date());
                        const expired = isPast(trialEnd);
                        return (
                          <button
                            onClick={() => {
                              setTrialTarget({ id: t.id, name: t.name });
                              setTrialDays("14");
                            }}
                            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium cursor-pointer hover:opacity-80 transition-opacity"
                            style={{
                              backgroundColor: expired ? 'hsl(var(--destructive) / 0.15)' : daysLeft <= 3 ? undefined : undefined,
                            }}
                            title="Click to extend trial"
                          >
                            {expired ? (
                              <span className="inline-flex items-center gap-1 text-destructive">
                                <AlertTriangle className="h-3 w-3" />
                                Expired — click to extend
                              </span>
                            ) : daysLeft <= 3 ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5">
                                <Clock className="h-3 w-3" />
                                {daysLeft}d left
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-muted-foreground">
                                <Clock className="h-3 w-3" />
                                {daysLeft}d left
                              </span>
                            )}
                          </button>
                        );
                      })() : t.subscription_status === "trial" ? (
                        <button
                          onClick={() => {
                            setTrialTarget({ id: t.id, name: t.name });
                            setTrialDays("14");
                          }}
                          className="text-xs text-primary underline cursor-pointer"
                        >
                          Set trial days
                        </button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    </td>
                    <td className="p-4">
                      {(() => {
                        const agreement = agreementMap.get(t.id);
                        if (agreement) {
                          return (
                            <button
                              onClick={() => handleDownloadAgreement(agreement)}
                              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium bg-green-100 text-green-800 hover:bg-green-200 transition-colors"
                            >
                              <FileText className="h-3 w-3" />
                              Signed {format(new Date(agreement.signed_at), "MMM d")}
                              <Download className="h-3 w-3" />
                            </button>
                          );
                        }
                        return (
                          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium bg-amber-100 text-amber-800">
                            Pending
                          </span>
                        );
                      })()}
                    </td>
                    <td className="p-4 text-sm text-muted-foreground">
                      {format(new Date(t.created_at), "MMM d, yyyy")}
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-1">
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setDetailsTenant(t)}
                              >
                                <Info className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>View & Edit Details</TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-primary hover:text-primary"
                                onClick={() => handleEnterTenant(t.slug)}
                              >
                                <LogIn className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Enter as Platform Admin</TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget({ id: t.id, name: t.name })}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CreateTenantDialog open={createOpen} onOpenChange={setCreateOpen} />

      <TenantDetailsDialog
        tenant={detailsTenant}
        open={!!detailsTenant}
        onOpenChange={(open) => !open && setDetailsTenant(null)}
      />

      <AlertDialog open={!!trialTarget} onOpenChange={(open) => !open && setTrialTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Set trial days</AlertDialogTitle>
            <AlertDialogDescription>
              Choose how many days <strong>{trialTarget?.name}</strong> should stay on trial before being blocked automatically.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-2">
            <label htmlFor="trial-days" className="text-sm font-medium text-foreground">
              Trial days
            </label>
            <Input
              id="trial-days"
              type="number"
              min="1"
              max="365"
              value={trialDays}
              onChange={(e) => setTrialDays(e.target.value)}
              placeholder="14"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                const days = parseInt(trialDays, 10);
                if (!days || days < 1) {
                  e.preventDefault();
                  toast.error("Enter a valid number of trial days.");
                  return;
                }

                if (trialTarget) {
                  const endDate = addDays(new Date(), days);
                  const year = endDate.getFullYear();
                  const month = String(endDate.getMonth() + 1).padStart(2, "0");
                  const day = String(endDate.getDate()).padStart(2, "0");
                  const trialEndsAt = `${year}-${month}-${day}T23:59:59`;
                  
                  updateTenant.mutate({
                    id: trialTarget.id,
                    subscription_status: "trial",
                    trial_ends_at: trialEndsAt,
                  });
                }

                setTrialTarget(null);
              }}
            >
              Save trial
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
