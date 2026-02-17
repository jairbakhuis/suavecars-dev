import { cn } from "@/lib/utils";
import { LucideIcon } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: {
    value: number;
    positive: boolean;
  };
  className?: string;
}

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  className,
}: StatCardProps) {
  return (
    <div
      className={cn(
        "stat-card group animate-fade-in",
        className
      )}
    >
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          <p className="text-2xl xl:text-3xl font-bold tracking-tight truncate">{value}</p>
          {subtitle && (
            <p className="text-xs xl:text-sm text-muted-foreground truncate">{subtitle}</p>
          )}
          {trend && (
            <p
              className={cn(
                "text-sm font-medium",
                trend.positive ? "text-status-available" : "text-destructive"
              )}
            >
              {trend.positive ? "+" : "-"}
              {Math.abs(trend.value)}% from last month
            </p>
          )}
        </div>
        <div className="rounded-lg bg-accent/10 p-2 xl:p-3 transition-colors group-hover:bg-accent/20 shrink-0">
          <Icon className="h-5 w-5 xl:h-6 xl:w-6 text-accent" />
        </div>
      </div>
    </div>
  );
}
