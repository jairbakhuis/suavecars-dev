import { useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable } from "@/components/ui/data-table";
import { TableFilters, FilterConfig } from "@/components/ui/table-filters";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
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
import { CouponFormDialog } from "@/components/coupons/CouponFormDialog";
import { formatCouponDiscount } from "@/lib/coupon-utils";
import { useCurrency } from "@/hooks/use-currency";
import { toast } from "sonner";
import { Plus, Edit, Trash2, Tag } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Coupons() {
  const { data: coupons, isLoading } = useCoupons();
  const updateCoupon = useUpdateCoupon();
  const deleteCoupon = useDeleteCoupon();
  const { format: formatMoney } = useCurrency();

  const [formOpen, setFormOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Coupon | null>(null);
  const [filters, setFilters] = useState<Record<string, string>>({});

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
      id: "status",
      label: "Status",
      type: "select",
      options: [
        { label: "All Status", value: "all" },
        { label: "Active", value: "active" },
        { label: "Inactive", value: "inactive" },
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

  // Apply filters
  const filtered = (coupons || []).filter((c) => {
    if (filters.search) {
      const q = filters.search.toLowerCase();
      if (!c.code.toLowerCase().includes(q) && !(c.description || "").toLowerCase().includes(q)) return false;
    }
    if (filters.discount_type && filters.discount_type !== "all" && c.discount_type !== filters.discount_type) return false;
    if (filters.status && filters.status !== "all") {
      if (filters.status === "active" && !c.is_active) return false;
      if (filters.status === "inactive" && c.is_active) return false;
    }
    if (filters.usage_limit_type && filters.usage_limit_type !== "all" && c.usage_limit_type !== filters.usage_limit_type) return false;
    return true;
  });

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
          const color = pct > 80 ? "bg-destructive" : pct > 50 ? "bg-yellow-500" : "bg-green-500";
          return (
            <div className="space-y-1 min-w-[100px]">
              <span className="text-sm">{row.usage_count} / {row.usage_limit} uses</span>
              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${Math.min(100, pct)}%` }} />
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
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AppLayout>
    );
  }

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

        <TableFilters
          filters={filterConfig}
          values={filters}
          onChange={setFilters}
        />

        {filtered.length === 0 && !Object.values(filters).some((v) => v && v !== "all") ? (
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
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <p className="text-muted-foreground mb-2">No coupons match your search</p>
            <button
              onClick={() => setFilters({})}
              className="text-sm text-primary hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={filtered}
            rowClassName={(row) =>
              cn(
                (isExpired(row) || isFullyUsed(row)) && "opacity-60",
                !row.is_active && !isExpired(row) && "opacity-75"
              )
            }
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
