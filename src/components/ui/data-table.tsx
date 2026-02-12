import { useState, useMemo } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";

interface Column<T> {
  header: string;
  accessorKey?: keyof T;
  cell?: (row: T) => React.ReactNode;
  className?: string;
  sortable?: boolean;
  // Custom sort function for complex sorting (e.g., nested objects)
  sortFn?: (a: T, b: T) => number;
}

type SortDirection = "asc" | "desc" | null;

interface SortState {
  columnIndex: number | null;
  direction: SortDirection;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
  isLoading?: boolean;
}

// Helper to get nested value from object using dot notation
function getNestedValue(obj: any, path: string): any {
  return path.split(".").reduce((current, key) => current?.[key], obj);
}

export function DataTable<T extends { id: string }>({
  columns,
  data,
  onRowClick,
  emptyMessage = "No data available",
  isLoading,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<SortState>({ columnIndex: null, direction: null });

  const handleSort = (columnIndex: number) => {
    const column = columns[columnIndex];
    if (!column.sortable && column.sortable !== undefined) return;
    
    // Default to sortable if accessorKey exists or sortFn is provided
    const isSortable = column.sortable ?? (!!column.accessorKey || !!column.sortFn);
    if (!isSortable) return;

    setSort((prev) => {
      if (prev.columnIndex !== columnIndex) {
        return { columnIndex, direction: "asc" };
      }
      if (prev.direction === "asc") {
        return { columnIndex, direction: "desc" };
      }
      if (prev.direction === "desc") {
        return { columnIndex: null, direction: null };
      }
      return { columnIndex, direction: "asc" };
    });
  };

  const sortedData = useMemo(() => {
    if (sort.columnIndex === null || sort.direction === null) {
      return data;
    }

    const column = columns[sort.columnIndex];
    const sorted = [...data].sort((a, b) => {
      // Use custom sort function if provided
      if (column.sortFn) {
        return column.sortFn(a, b);
      }

      // Use accessorKey for sorting
      if (column.accessorKey) {
        const aValue = getNestedValue(a, column.accessorKey as string);
        const bValue = getNestedValue(b, column.accessorKey as string);

        // Handle null/undefined
        if (aValue == null && bValue == null) return 0;
        if (aValue == null) return 1;
        if (bValue == null) return -1;

        // Handle different types
        if (typeof aValue === "number" && typeof bValue === "number") {
          return aValue - bValue;
        }
        if (typeof aValue === "string" && typeof bValue === "string") {
          return aValue.localeCompare(bValue);
        }
        if (aValue instanceof Date && bValue instanceof Date) {
          return aValue.getTime() - bValue.getTime();
        }

        // Fallback to string comparison
        return String(aValue).localeCompare(String(bValue));
      }

      return 0;
    });

    return sort.direction === "desc" ? sorted.reverse() : sorted;
  }, [data, sort, columns]);

  if (isLoading) {
    return (
      <div className="flex h-48 items-center justify-center rounded-lg border bg-card">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded-lg border bg-card text-muted-foreground">
        {emptyMessage}
      </div>
    );
  }

  const getSortIcon = (columnIndex: number) => {
    if (sort.columnIndex !== columnIndex) {
      return <ArrowUpDown className="ml-1 h-3 w-3 opacity-50" />;
    }
    if (sort.direction === "asc") {
      return <ArrowUp className="ml-1 h-3 w-3" />;
    }
    return <ArrowDown className="ml-1 h-3 w-3" />;
  };

  const isColumnSortable = (column: Column<T>) => {
    return column.sortable ?? (!!column.accessorKey || !!column.sortFn);
  };

  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((column, index) => {
              const sortable = isColumnSortable(column);
              return (
                <TableHead
                  key={index}
                  className={cn(
                    column.className,
                    sortable && "cursor-pointer select-none hover:bg-muted/50"
                  )}
                  onClick={() => sortable && handleSort(index)}
                >
                  <div className="flex items-center">
                    {column.header}
                    {sortable && getSortIcon(index)}
                  </div>
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedData.map((row) => (
            <TableRow
              key={row.id}
              onClick={() => onRowClick?.(row)}
              className={cn(
                onRowClick && "cursor-pointer hover:bg-muted/50"
              )}
            >
              {columns.map((column, index) => (
                <TableCell key={index} className={column.className}>
                  {column.cell
                    ? column.cell(row)
                    : column.accessorKey
                    ? String(row[column.accessorKey] ?? "")
                    : ""}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
