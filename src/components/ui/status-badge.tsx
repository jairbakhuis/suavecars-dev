import { cn } from "@/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";

const statusBadgeVariants = cva(
  "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        available: "bg-status-available text-white",
        rented: "bg-status-rented text-white",
        maintenance: "bg-status-maintenance text-white",
        reserved: "bg-status-reserved text-white",
        pending: "bg-warning text-warning-foreground",
        confirmed: "bg-status-reserved text-white",
        active: "bg-status-available text-white",
        completed: "bg-muted text-muted-foreground",
        cancelled: "bg-destructive text-destructive-foreground",
        paid: "bg-status-available text-white",
        partial: "bg-warning text-warning-foreground",
        overdue: "bg-destructive text-destructive-foreground",
        refunded: "bg-muted text-muted-foreground",
        minor: "bg-warning text-warning-foreground",
        moderate: "bg-status-rented text-white",
        severe: "bg-destructive text-destructive-foreground",
        // Extra categories - using semantic tokens
        insurance: "bg-primary text-primary-foreground",
        equipment: "bg-accent text-accent-foreground",
        service: "bg-secondary text-secondary-foreground",
        fee: "bg-warning text-warning-foreground",
        // Vehicle sold status
        sold: "bg-muted text-muted-foreground",
        // Subscription statuses
        trial: "bg-secondary text-secondary-foreground",
        suspended: "bg-destructive text-destructive-foreground",
      },
    },
    defaultVariants: {
      variant: "available",
    },
  }
);

export interface StatusBadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof statusBadgeVariants> {
  children: React.ReactNode;
}

export function StatusBadge({
  className,
  variant,
  children,
  ...props
}: StatusBadgeProps) {
  return (
    <span
      className={cn(statusBadgeVariants({ variant }), className)}
      {...props}
    >
      {children}
    </span>
  );
}

// Helper to map status strings to variants
export function getStatusVariant(status: string): StatusBadgeProps["variant"] {
  const statusMap: Record<string, StatusBadgeProps["variant"]> = {
    available: "available",
    rented: "rented",
    maintenance: "maintenance",
    reserved: "reserved",
    pending: "pending",
    confirmed: "confirmed",
    active: "active",
    completed: "completed",
    cancelled: "cancelled",
    paid: "paid",
    partial: "partial",
    overdue: "overdue",
    refunded: "refunded",
    minor: "minor",
    moderate: "moderate",
    severe: "severe",
    sold: "sold",
    trial: "trial",
    suspended: "suspended",
  };
  return statusMap[status] || "pending";
}
