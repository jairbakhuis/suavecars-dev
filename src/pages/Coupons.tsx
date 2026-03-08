import { useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable } from "@/components/ui/data-table";
import { TableFilters, FilterConfig } from "@/components/ui/table-filters";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { useCoupons, useUpdateCoupon, useDeleteCoupon, Coupon } from "@/hooks/use-coupons";
import { useCouponStats } from "@/hooks/use-coupon-stats";
import { CouponFormDialog } from "@/components/coupons/CouponFormDialog";
import { formatCouponDiscount } from "@/lib/coupon-utils";
import { useCurrency } from "@/hooks/use-currency";
import { toast } from "sonner";
import { Plus, Edit, Trash2, Tag, Hash, TrendingDown, BarChart3, Percent } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Coupons() {
  const { data: coupons, isLoading } = useCoupons();
  const { data: stats, isLoading: statsLoading } = useCouponStats(coupons);
  const updateCoupon = useUpdateCoupon();
  const deleteCoupon = useDeleteCoupon();
  const { format: formatCurrencyValue } = useCurrency();

  const [formOpen, setFormOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Coupon | null>(null);
  const [filteredData, setFilteredData] = useState<Coupon[]>([]);

  const filterConfig: FilterConfig[] = [
    {
      id: "search",
      label: "Search",
      type: "search",
      placeholder: "Search coupons...",
      searchFields: ["code", "description"],
    },
    {
      id: "discount_type",
      label: "Type",
      type: "select",
      options: [
        { label: "All Types", value: "all" },
        { label: "Percentage", value: "percentage" },
        { label: "Fixed", value: "fixed" },
        { label: "Conditional", value: "conditional" },
      ],
    },
    {
      id: "usage_limit_type",
      label: "Usage",
      type: "select",
      options: [
        { label: "All Usage", value: "all" },
        { label: "Single Use", value: "single" },
        { label: "Limited", value: "limited" },
        { label: "Unlimited", value: "unlimited" },
      ],
    },
  ];

  const handleToggleActive = async (coupon: Coupon) => {
    try {
      await updateCoupon.mutateAsync({ id: coupon.id, is_active: !coupon.is_active } as any);
      toast.success(`Coupon ${coupon.code} ${coupon.is_active ? "deactivated" : "activated"}`);
    } catch {
      toast.error("Failed to update coupon status");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteCoupon.mutateAsync(deleteTarget.id);
      toast.success(`Coupon ${deleteTarget.code} deleted`);
      setDeleteTarget(null);
    } catch {
      toast.error("Failed to delete coupon");
    }
  };

  const isExpired = (c: Coupon) => c.valid_until && c.valid_until < new Date().toISOString().split("T")[0];
  const isFullyUsed = (c: Coupon) =>
    (c.usage_limit_type === "single" && c.usage_count >= 1) ||
    (c.usage_limit_type === "limited" && c.usage_limit !== null && c.usage_count >= c.usage_limit);

  const allData = coupons || [];

  // Stats computations
  const totalCoupons = allData.length;
  const activeCoupons = allData.filter((c) => c.is_active).length;
  const totalTimesUsed = allData.reduce((sum, c) => sum + c.usage_count, 0);
  const totalDiscountGiven = stats?.totalDiscountGiven ?? 0;
  const avgDiscountPerUse = totalTimesUsed > 0 ? totalDiscountGiven / totalTimesUsed : 0;

  const columns = [
    {
      header: "Code",
      accessorKey: "code" as const,
      cell: (row: Coupon) => (
        <span className={cn(
          "font-mono font-semibold text-sm px-2 py-0.5 rounded bg-muted",
          (isExpired(row) || !row.is_active || isFullyUsed(row)) && "opacity-50"
        )}>
          {row.code}
        </span>
      ),
    },
    {
      header: "Discount",
      accessorKey: "discount_type" as const,
      cell: (row: Coupon) => (
        <span className={(isExpired(row) || !row.is_active) ? "text-muted-foreground" : ""}>
          {formatCouponDiscount(row)}
        </span>
      ),
    },
    {
      header: "Usage",
      accessorKey: "usage_count" as const,
      cell: (row: Coupon) => {
        if (row.usage_limit_type === "single") {
          return row.usage_count >= 1
            ? <Badge variant="destructive" className="text-xs">Used</Badge>
            : <Badge variant="secondary" className="text-xs">Single Use</Badge>;
        }
        if (row.usage_limit_type === "limited" && row.usage_limit) {
          const pct = (row.usage_count / row.usage_limit) * 100;
          const colorClass = pct > 80 ? "bg-destructive" : pct > 50 ? "bg-yellow-500" : "bg-primary";
          return (
            <div className="space-y-1 min-w-[100px]">
              <span className="text-sm">{row.usage_count} / {row.usage_limit} uses</span>
              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div className={cn("h-full rounded-full transition-all", colorClass)} style={{ width: `${Math.min(100, pct)}%` }} />
              </div>
            </div>
          );
        }
        return <span className="text-sm">∞ · {row.usage_count} uses</span>;
      },
    },
    {
      header: "Validity",
      accessorKey: "valid_from" as const,
      cell: (row: Coupon) => {
        if (isExpired(row)) return <Badge variant="destructive" className="text-xs">Expired</Badge>;
        if (!row.valid_from && !row.valid_until) return <span className="text-sm text-muted-foreground">Always valid</span>;
        if (row.valid_from && row.valid_until) return <span className="text-sm">{row.valid_from} – {row.valid_until}</span>;
        if (row.valid_from) return <span className="text-sm">From {row.valid_from}</span>;
        return <span className="text-sm">Until {row.valid_until}</span>;
      },
    },
    {
      header: "Status",
      accessorKey: "is_active" as const,
      cell: (row: Coupon) => (
        <Switch
          checked={row.is_active}
          onCheckedChange={() => handleToggleActive(row)}
        />
      ),
    },
    {
      header: "Actions",
      accessorKey: "id" as const,
      cell: (row: Coupon) => (
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => { setEditingCoupon(row); setFormOpen(true); }}
          >
            <Edit className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setDeleteTarget(row)}
            className="text-destructive hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  if (isLoading) {
    return (
      <AppLayout>
        <div className="p-4 md:p-6 space-y-6">
          <Skeleton className="h-10 w-48" />
          <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
            {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24" />)}
          </div>
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AppLayout>
    );
  }

  const displayData = filteredData.length > 0 || allData.length === 0 ? filteredData : allData;

  return (
    <AppLayout>
      <div className="p-4 md:p-6 space-y-6">
        <PageHeader
          title="Coupons"
          description="Create and manage discount codes for your customers"
        >
          <Button onClick={() => { setEditingCoupon(null); setFormOpen(true); }}>
            <Plus className="h-4 w-4 mr-2" />
            Create Coupon
          </Button>
        </PageHeader>

        {/* Stats Cards */}
        <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
          <StatCard
            title="Total Coupons"
            value={totalCoupons}
            subtitle={`${activeCoupons} active`}
            icon={Tag}
          />
          <StatCard
            title="Times Used"
            value={totalTimesUsed}
            subtitle={`${stats?.reservationsWithCoupons ?? 0} reservations`}
            icon={Hash}
          />
          <StatCard
            title="Total Discount Given"
            value={statsLoading ? "..." : formatCurrencyValue(totalDiscountGiven)}
            icon={TrendingDown}
            className="bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-800"
          />
          <StatCard
            title="Avg Discount / Use"
            value={statsLoading ? "..." : formatCurrencyValue(avgDiscountPerUse)}
            icon={Percent}
          />
        </div>

        {/* Coupon Performance Breakdown */}
        {stats && stats.performance.length > 0 && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <BarChart3 className="h-4 w-4" />
                Coupon Performance
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {stats.performance.map((p) => {
                  const maxDiscount = stats.performance[0]?.totalDiscount || 1;
                  const barWidth = (p.totalDiscount / maxDiscount) * 100;
                  return (
                    <div key={p.coupon_code} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-xs px-1.5 py-0.5 rounded bg-muted">
                            {p.coupon_code}
                          </span>
                          {!p.is_active && (
                            <Badge variant="secondary" className="text-xs">Inactive</Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-4 text-muted-foreground">
                          <span>{p.timesUsed} uses</span>
                          <span className="font-medium text-foreground">
                            {formatCurrencyValue(p.totalDiscount)}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-destructive/60 transition-all"
                          style={{ width: `${Math.max(2, barWidth)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {allData.length > 0 && (
          <TableFilters
            filters={filterConfig}
            data={allData}
            onFilteredDataChange={setFilteredData}
          />
        )}

        {allData.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="rounded-full bg-muted p-6 mb-4">
              <Tag className="h-10 w-10 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-semibold mb-1">No coupons yet</h3>
            <p className="text-muted-foreground mb-4">Create your first coupon code to start offering discounts</p>
            <Button onClick={() => { setEditingCoupon(null); setFormOpen(true); }}>
              <Plus className="h-4 w-4 mr-2" />
              Create Coupon
            </Button>
          </div>
        ) : displayData.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <p className="text-muted-foreground mb-2">No coupons match your search</p>
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={displayData}
          />
        )}

        <CouponFormDialog
          open={formOpen}
          onOpenChange={(open) => {
            setFormOpen(open);
            if (!open) setEditingCoupon(null);
          }}
          coupon={editingCoupon}
        />

        {/* Delete Confirmation */}
        <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Delete coupon <span className="font-mono">{deleteTarget?.code}</span>?
              </AlertDialogTitle>
              <AlertDialogDescription>
                This action cannot be undone. Any customer who tries to use this code will receive an error.
                {deleteTarget && deleteTarget.usage_count > 0 && (
                  <span className="block mt-2">
                    This coupon has been used {deleteTarget.usage_count} time(s). Deleting it will not affect completed bookings.
                  </span>
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDelete}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AppLayout>
  );
}
