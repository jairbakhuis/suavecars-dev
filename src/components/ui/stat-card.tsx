import { cn } from "@/lib/utils";
import { LucideIcon } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string | number;
  secondaryValue?: string;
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
  secondaryValue,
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
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs sm:text-sm font-medium text-muted-foreground leading-tight line-clamp-2">{title}</p>
          <p className="text-lg sm:text-xl xl:text-2xl font-bold tracking-tight truncate">{value}</p>
          {secondaryValue && (
            <p className="text-xs text-muted-foreground/70 truncate">{secondaryValue}</p>
          )}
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
        <div className="rounded-lg bg-accent/10 p-2 transition-colors group-hover:bg-accent/20 shrink-0">
          <Icon className="h-4 w-4 xl:h-6 xl:w-6 text-accent" />
        </div>
      </div>
    </div>
  );
}
