import { useState, useMemo, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Badge } from "@/components/ui/badge";
import { Search, X, Filter, CalendarIcon } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { DateRange } from "react-day-picker";

// Filter types
export type FilterType = "search" | "select" | "multiselect" | "daterange";

export interface FilterOption {
  label: string;
  value: string;
}

export interface FilterConfig {
  id: string;
  label: string;
  type: FilterType;
  placeholder?: string;
  options?: FilterOption[];
  // For search: which fields to search in
  searchFields?: string[];
}

export interface FilterValues {
  [key: string]: string | string[] | DateRange | undefined;
}

interface TableFiltersProps<T> {
  filters: FilterConfig[];
  data: T[];
  onFilteredDataChange: (filteredData: T[]) => void;
  className?: string;
}

// Helper to get nested value from object using dot notation
function getNestedValue(obj: any, path: string): any {
  return path.split(".").reduce((current, key) => current?.[key], obj);
}

export function TableFilters<T extends Record<string, any>>({
  filters,
  data,
  onFilteredDataChange,
  className,
}: TableFiltersProps<T>) {
  const [filterValues, setFilterValues] = useState<FilterValues>({});
  const [showFilters, setShowFilters] = useState(false);

  // Count active filters (excluding empty search)
  const activeFilterCount = useMemo(() => {
    return Object.entries(filterValues).filter(([key, value]) => {
      if (value === undefined || value === "" || value === "all") return false;
      if (Array.isArray(value) && value.length === 0) return false;
      if (typeof value === "object" && "from" in value && !value.from) return false;
      return true;
    }).length;
  }, [filterValues]);

  // Apply filters to data
  const filteredData = useMemo(() => {
    let result = [...data];

    filters.forEach((filter) => {
      const value = filterValues[filter.id];
      if (value === undefined || value === "" || value === "all") return;

      switch (filter.type) {
        case "search":
          if (typeof value === "string" && value.trim()) {
            const searchTerm = value.toLowerCase().trim();
            result = result.filter((item) => {
              // Search in specified fields or all string fields
              const fieldsToSearch = filter.searchFields || Object.keys(item);
              return fieldsToSearch.some((field) => {
                const fieldValue = getNestedValue(item, field);
                if (typeof fieldValue === "string") {
                  return fieldValue.toLowerCase().includes(searchTerm);
                }
                if (typeof fieldValue === "number") {
                  return fieldValue.toString().includes(searchTerm);
                }
                return false;
              });
            });
          }
          break;

        case "select":
          if (typeof value === "string") {
            result = result.filter((item) => {
              const fieldValue = getNestedValue(item, filter.id);
              return fieldValue === value;
            });
          }
          break;

        case "multiselect":
          if (Array.isArray(value) && value.length > 0) {
            result = result.filter((item) => {
              const fieldValue = getNestedValue(item, filter.id);
              return value.includes(fieldValue);
            });
          }
          break;

        case "daterange":
          if (typeof value === "object" && "from" in value && value.from) {
            const dateRange = value as DateRange;
            result = result.filter((item) => {
              const fieldValue = getNestedValue(item, filter.id);
              if (!fieldValue) return false;
              const itemDate = new Date(fieldValue);
              const fromDate = dateRange.from!;
              const toDate = dateRange.to || dateRange.from!;
              return itemDate >= fromDate && itemDate <= toDate;
            });
          }
          break;
      }
    });

    return result;
  }, [data, filterValues, filters]);

  // Update parent when filtered data changes - use useEffect to avoid render loop
  useEffect(() => {
    onFilteredDataChange(filteredData);
  }, [filteredData, onFilteredDataChange]);

  const updateFilter = (id: string, value: any) => {
    setFilterValues((prev) => ({ ...prev, [id]: value }));
  };

  const clearFilter = (id: string) => {
    setFilterValues((prev) => {
      const newValues = { ...prev };
      delete newValues[id];
      return newValues;
    });
  };

  const clearAllFilters = () => {
    setFilterValues({});
  };

  // Separate search filter from other filters
  const searchFilter = filters.find((f) => f.type === "search");
  const otherFilters = filters.filter((f) => f.type !== "search");

  return (
    <div className={cn("space-y-3", className)}>
      {/* Main filter bar */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Search input */}
        {searchFilter && (
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={searchFilter.placeholder || "Search..."}
              value={(filterValues[searchFilter.id] as string) || ""}
              onChange={(e) => updateFilter(searchFilter.id, e.target.value)}
              className="pl-9 pr-9"
            />
            {filterValues[searchFilter.id] && (
              <Button
                variant="ghost"
                size="icon"
                className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6"
                onClick={() => clearFilter(searchFilter.id)}
              >
                <X className="h-3 w-3" />
              </Button>
            )}
          </div>
        )}

        {/* Filter toggle button */}
        {otherFilters.length > 0 && (
          <Button
            variant={showFilters ? "secondary" : "outline"}
            size="sm"
            onClick={() => setShowFilters(!showFilters)}
            className="gap-2"
          >
            <Filter className="h-4 w-4" />
            Filters
            {activeFilterCount > 0 && (
              <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-xs">
                {activeFilterCount}
              </Badge>
            )}
          </Button>
        )}

        {/* Clear all button */}
        {activeFilterCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearAllFilters}
            className="text-muted-foreground"
          >
            Clear all
          </Button>
        )}
      </div>

      {/* Expandable filter options */}
      {showFilters && otherFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg border bg-muted/30">
          {otherFilters.map((filter) => (
            <div key={filter.id} className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground whitespace-nowrap">
                {filter.label}:
              </span>

              {filter.type === "select" && filter.options && (
                <Select
                  value={(filterValues[filter.id] as string) || "all"}
                  onValueChange={(value) => updateFilter(filter.id, value)}
                >
                  <SelectTrigger className="w-[140px] h-8">
                    <SelectValue placeholder={filter.placeholder || "All"} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {filter.options.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {filter.type === "daterange" && (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className={cn(
                        "justify-start text-left font-normal h-8",
                        !filterValues[filter.id] && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {filterValues[filter.id] &&
                      typeof filterValues[filter.id] === "object" &&
                      "from" in (filterValues[filter.id] as DateRange) ? (
                        <>
                          {format((filterValues[filter.id] as DateRange).from!, "MMM d")}
                          {(filterValues[filter.id] as DateRange).to && (
                            <> - {format((filterValues[filter.id] as DateRange).to!, "MMM d")}</>
                          )}
                        </>
                      ) : (
                        <span>{filter.placeholder || "Pick dates"}</span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      initialFocus
                      mode="range"
                      selected={filterValues[filter.id] as DateRange}
                      onSelect={(range) => updateFilter(filter.id, range)}
                      numberOfMonths={2}
                    />
                    {filterValues[filter.id] && (
                      <div className="p-2 border-t">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => clearFilter(filter.id)}
                          className="w-full"
                        >
                          Clear dates
                        </Button>
                      </div>
                    )}
                  </PopoverContent>
                </Popover>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
