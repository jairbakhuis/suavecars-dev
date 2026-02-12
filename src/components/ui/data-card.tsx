import { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./card";
import { Input } from "./input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";
import { Skeleton } from "./skeleton";
import { Search } from "lucide-react";

interface FilterOption {
  value: string;
  label: string;
}

interface DataCardProps {
  title: string;
  description?: string;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  filterOptions?: FilterOption[];
  filterValue?: string;
  onFilterChange?: (value: string) => void;
  filterPlaceholder?: string;
  isLoading?: boolean;
  isEmpty?: boolean;
  emptyMessage?: string;
  skeletonCount?: number;
  children: ReactNode;
  className?: string;
}

export function DataCard({
  title,
  description,
  searchPlaceholder = "Search...",
  searchValue,
  onSearchChange,
  filterOptions,
  filterValue,
  onFilterChange,
  filterPlaceholder = "Filter",
  isLoading = false,
  isEmpty = false,
  emptyMessage = "No items found",
  skeletonCount = 5,
  children,
  className,
}: DataCardProps) {
  const showFilters = onSearchChange || (filterOptions && onFilterChange);

  return (
    <Card className={className}>
      <CardHeader className="pb-3 md:pb-6">
        <CardTitle className="text-lg md:text-xl">{title}</CardTitle>
        {description && (
          <CardDescription className="text-sm">{description}</CardDescription>
        )}
      </CardHeader>
      <CardContent>
        {showFilters && (
          <div className="flex flex-col gap-3 md:flex-row md:gap-4 mb-4 md:mb-6">
            {onSearchChange && (
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={searchPlaceholder}
                  value={searchValue}
                  onChange={(e) => onSearchChange(e.target.value)}
                  className="pl-9"
                />
              </div>
            )}
            {filterOptions && onFilterChange && (
              <Select value={filterValue} onValueChange={onFilterChange}>
                <SelectTrigger className="w-full md:w-[180px]">
                  <SelectValue placeholder={filterPlaceholder} />
                </SelectTrigger>
                <SelectContent>
                  {filterOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        )}

        {isLoading ? (
          <div className="space-y-3">
            {[...Array(skeletonCount)].map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : isEmpty ? (
          <div className="text-center py-12 text-muted-foreground">
            {emptyMessage}
          </div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}

// Reusable list item for mobile cards
interface DataCardItemProps {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
}

export function DataCardItem({ children, onClick, className }: DataCardItemProps) {
  return (
    <div
      className={cn(
        "rounded-lg border p-4 space-y-3",
        onClick && "cursor-pointer hover:bg-muted/50 transition-colors",
        className
      )}
      onClick={onClick}
    >
      {children}
    </div>
  );
}

// Reusable stat card component
interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: ReactNode;
  isLoading?: boolean;
}

export function StatCard({ title, value, subtitle, icon, isLoading }: StatCardProps) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-xs md:text-sm font-medium">{title}</CardTitle>
        {icon}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-7 w-16" />
        ) : (
          <>
            <div className="text-xl md:text-2xl font-bold">{value}</div>
            {subtitle && (
              <p className="text-xs text-muted-foreground">{subtitle}</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
