import { useEffect, useMemo, useState } from "react";
import { format, isSameDay, isBefore, startOfDay, isSameMonth, addDays } from "date-fns";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DayPicker, DateRange } from "react-day-picker";
import { useCarModelCalendarAvailability, isRangeAvailable } from "@/hooks/use-car-model-calendar";
import { useTenant } from "@/contexts/TenantContext";
import { useBusinessSettings } from "@/hooks/use-settings";
import { toast } from "sonner";
import { calculateRentalDays } from "@/lib/pricing-utils";
import { combineDateAndTime } from "@/lib/date-time-utils";

interface AvailabilityCalendarProps {
  modelId: string;
  selectedRange: DateRange | undefined;
  onRangeSelect: (range: DateRange | undefined) => void;
  pickupTime?: string;
  returnTime?: string;
  className?: string;
}

export function AvailabilityCalendar({
  modelId,
  selectedRange,
  onRangeSelect,
  pickupTime = "09:00",
  returnTime = "09:00",
  className,
}: AvailabilityCalendarProps) {
  const [viewMonth, setViewMonth] = useState(selectedRange?.from ?? new Date());
  const { tenantId } = useTenant();
  const { data: settings = [] } = useBusinessSettings();
  const minReservationDays = parseInt(settings.find((s) => s.key === "min_reservation_days")?.value || "1");
  const gracePeriodHours = parseFloat(settings.find((s) => s.key === "grace_period_hours")?.value || "0");
  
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

  const isDateUnavailable = (date: Date) => {
    return disabledDays.some((d) => isSameDay(d, date));
  };

  /**
   * When picking a start date, check if enough consecutive available days
   * follow to satisfy the minimum reservation duration.
   */
  const hasEnoughConsecutiveDays = (date: Date, minDays: number): boolean => {
    if (minDays <= 1) return true;
    for (let i = 1; i <= minDays; i++) {
      if (isDateUnavailable(addDays(date, i))) return false;
    }
    return true;
  };

  /**
   * Once a start date is picked, find the first unavailable date after it
   * and disable everything from that date onward so users can't span gaps.
   */
  const maxSelectableDate = useMemo((): Date | undefined => {
    if (!selectedRange?.from || selectedRange?.to) return undefined;
    const from = selectedRange.from;
    const sorted = [...disabledDays]
      .filter((d) => d > from)
      .sort((a, b) => a.getTime() - b.getTime());
    return sorted.length > 0 ? sorted[0] : undefined;
  }, [selectedRange, disabledDays]);

  const isDayDisabled = (date: Date) => {
    if (isLoading) return true;
    if (isBefore(date, today)) return true;
    if (isDateUnavailable(date)) return true;
    // When picking end date, disable everything past first blocked date
    if (maxSelectableDate && date >= maxSelectableDate) return true;
    // When picking end date, disable dates too close to start (minimum rental days)
    if (selectedRange?.from && !selectedRange?.to && minReservationDays > 1) {
      const minEndDate = addDays(selectedRange.from, minReservationDays);
      if (date > selectedRange.from && date < minEndDate) return true;
    }
    // When picking start date, check minimum rental days feasibility
    if (!selectedRange?.from || selectedRange?.to) {
      if (!hasEnoughConsecutiveDays(date, minReservationDays)) return true;
    }
    return false;
  };

  const handleSelect = (range: DateRange | undefined) => {
    if (isLoading) return;

    if (!range?.from) {
      onRangeSelect(undefined);
      return;
    }

    // If a full range is already selected and user clicks a new date,
    // treat it as picking a new start date (reset the range)
    if (selectedRange?.from && selectedRange?.to && range.from && !isSameDay(range.from, selectedRange.from)) {
      // DayPicker may set the clicked date as `from` or `to` depending on position.
      // We want to always start fresh with the clicked date as start.
      const clickedDate = range.to && !isSameDay(range.to, selectedRange.to) ? range.to : range.from;
      onRangeSelect({ from: clickedDate, to: undefined });
      return;
    }

    // Validate range availability
    if (range.from && range.to && availability) {
      if (!isRangeAvailable(availability, range.from, range.to)) {
        onRangeSelect({ from: range.from, to: undefined });
        return;
      }
      // Enforce minimum reservation days — reject and notify
      const rentalDays = calculateRentalDays(combineDateAndTime(range.from, pickupTime), combineDateAndTime(range.to, returnTime), gracePeriodHours);
      if (rentalDays < minReservationDays) {
        toast.error(`Minimum rental duration is ${minReservationDays} day${minReservationDays > 1 ? "s" : ""}. Please select a longer period.`);
        onRangeSelect({ from: range.from, to: undefined });
        return;
      }
    }
    onRangeSelect(range);
  };

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Select Dates</h3>
        <div className="flex items-center gap-3">
          {minReservationDays > 1 && (
            <span className="text-xs text-muted-foreground">
              Minimum {minReservationDays} days
            </span>
          )}
          {selectedRange?.from && (
            <Button 
              variant="outline" 
              size="sm"
              className="h-7 text-xs"
              onClick={() => onRangeSelect(undefined)}
            >
              Clear dates
            </Button>
          )}
        </div>
      </div>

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

      {selectedRange?.from && (
        <div className="flex items-center justify-between text-sm bg-muted/50 rounded-lg p-3">
          <div>
            <span className="text-muted-foreground">
              {selectedRange.to ? "Selected: " : "Start: "}
            </span>
            <span className="font-medium">
              {selectedRange.to
                ? `${format(selectedRange.from, "MMM d")} - ${format(selectedRange.to, "MMM d, yyyy")}`
                : `${format(selectedRange.from, "MMM d, yyyy")} — now select end date`}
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