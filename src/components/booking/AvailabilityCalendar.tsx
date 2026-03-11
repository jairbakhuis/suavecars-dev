import { useEffect, useMemo, useState } from "react";
import { format, isSameDay, isBefore, startOfDay, isSameMonth } from "date-fns";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DayPicker, DateRange } from "react-day-picker";
import { useCarModelCalendarAvailability, isRangeAvailable } from "@/hooks/use-car-model-calendar";
import { useTenant } from "@/contexts/TenantContext";

interface AvailabilityCalendarProps {
  modelId: string;
  selectedRange: DateRange | undefined;
  onRangeSelect: (range: DateRange | undefined) => void;
  className?: string;
}

export function AvailabilityCalendar({
  modelId,
  selectedRange,
  onRangeSelect,
  className,
}: AvailabilityCalendarProps) {
  const [viewMonth, setViewMonth] = useState(selectedRange?.from ?? new Date());
  const { tenantId } = useTenant();
  
  const { data: availability, isLoading } = useCarModelCalendarAvailability(modelId, viewMonth, tenantId);

  const today = startOfDay(new Date());

  const firstAvailableDate = useMemo(
    () => availability?.find((day) => day.available && !isBefore(day.date, today))?.date,
    [availability, today]
  );

  useEffect(() => {
    if (!selectedRange?.from && firstAvailableDate && !isSameMonth(viewMonth, firstAvailableDate)) {
      setViewMonth(firstAvailableDate);
    }
  }, [firstAvailableDate, selectedRange?.from, viewMonth]);

  // Determine which days should be disabled (unavailable or in the past)
  const disabledDays = useMemo(() => {
    const disabled: Date[] = [];
    
    availability?.forEach((day) => {
      if (!day.available || isBefore(day.date, today)) {
        disabled.push(day.date);
      }
    });
    
    return disabled;
  }, [availability, today]);

  const isDayDisabled = (date: Date) => {
    if (isLoading) return true;
    if (isBefore(date, today)) return true;
    return disabledDays.some((disabledDate) => isSameDay(disabledDate, date));
  };

  const handleSelect = (range: DateRange | undefined) => {
    if (isLoading) return;

    // Validate range availability
    if (range?.from && range?.to && availability) {
      if (!isRangeAvailable(availability, range.from, range.to)) {
        // If the full range isn't available, just set the from date
        onRangeSelect({ from: range.from, to: undefined });
        return;
      }
    }
    onRangeSelect(range);
  };

  return (
    <div className={cn("space-y-4", className)}>
      <h3 className="font-semibold">Select Dates</h3>

      <div className="border rounded-lg p-4 bg-card">
        {isLoading && (
          <p className="mb-3 text-sm text-muted-foreground">Checking availability…</p>
        )}
        <DayPicker
          mode="range"
          selected={selectedRange}
          onSelect={handleSelect}
          numberOfMonths={2}
          month={viewMonth}
          onMonthChange={setViewMonth}
          disabled={isDayDisabled}
          className="pointer-events-auto"
          classNames={{
            months: "flex flex-col sm:flex-row gap-4",
            month: "space-y-4",
            caption: "flex justify-center relative items-center h-10",
            caption_label: "text-sm font-medium",
            nav: "flex items-center gap-1",
            nav_button: cn(
              "h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100 inline-flex items-center justify-center rounded-md border border-input hover:bg-accent hover:text-accent-foreground"
            ),
            nav_button_previous: "absolute left-1",
            nav_button_next: "absolute right-1",
            table: "w-full border-collapse",
            head_row: "flex",
            head_cell: "text-muted-foreground w-9 font-normal text-xs",
            row: "flex w-full mt-1",
            cell: cn(
              "relative h-9 w-9 text-center text-sm p-0 focus-within:relative focus-within:z-20",
              "[&:has([aria-selected])]:bg-accent [&:has([aria-selected].day-range-end)]:rounded-r-md [&:has([aria-selected].day-range-start)]:rounded-l-md"
            ),
            day: cn(
              "h-9 w-9 p-0 font-normal aria-selected:opacity-100 rounded-md hover:bg-accent hover:text-accent-foreground inline-flex items-center justify-center"
            ),
            day_range_start: "day-range-start bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground",
            day_range_end: "day-range-end bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground",
            day_selected: "bg-accent text-accent-foreground",
            day_today: "border border-primary",
            day_outside: "opacity-50",
            day_disabled: "text-muted-foreground opacity-50",
            day_range_middle: "aria-selected:bg-accent/50 aria-selected:text-accent-foreground",
            day_hidden: "invisible",
          }}
        />
      </div>

      {selectedRange?.from && selectedRange?.to && (
        <div className="flex items-center justify-between text-sm bg-muted/50 rounded-lg p-3">
          <div>
            <span className="text-muted-foreground">Selected: </span>
            <span className="font-medium">
              {format(selectedRange.from, "MMM d")} - {format(selectedRange.to, "MMM d, yyyy")}
            </span>
          </div>
          <Button 
            variant="ghost" 
            size="sm"
            onClick={() => onRangeSelect(undefined)}
          >
            Clear
          </Button>
        </div>
      )}
    </div>
  );
}
