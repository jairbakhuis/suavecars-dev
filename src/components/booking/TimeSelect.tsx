import { useMemo } from "react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Clock } from "lucide-react";
import { useBusinessSettings } from "@/hooks/use-settings";

/**
 * Parse an opening hours string like "8:00 - 17:00" into start/end hours.
 * Returns null for "Closed" or unparseable values.
 */
function parseOpeningHours(value: string): { start: number; end: number } | null {
  if (!value || value.toLowerCase() === "closed") return null;
  const match = value.match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return {
    start: parseInt(match[1]) * 60 + parseInt(match[2]),
    end: parseInt(match[3]) * 60 + parseInt(match[4]),
  };
}

/**
 * Generate time slots in 30-minute increments between start and end (in minutes from midnight).
 */
function generateTimeSlots(startMinutes: number, endMinutes: number, stepMinutes = 30): string[] {
  const slots: string[] = [];
  for (let m = startMinutes; m <= endMinutes; m += stepMinutes) {
    const hours = Math.floor(m / 60);
    const mins = m % 60;
    slots.push(`${hours.toString().padStart(2, "0")}:${mins.toString().padStart(2, "0")}`);
  }
  return slots;
}

/**
 * Get default opening hours range (fallback if no settings).
 */
function getDefaultRange() {
  return { start: 8 * 60, end: 17 * 60 }; // 08:00 - 17:00
}

/**
 * Hook that returns the available time slots based on opening hours from settings.
 * Returns the widest range across all configured days.
 */
export function useAvailableTimeSlots() {
  const { data: settings } = useBusinessSettings();

  return useMemo(() => {
    const weekdays = settings?.find((s) => s.key === "opening_hours_weekdays")?.value;
    const saturday = settings?.find((s) => s.key === "opening_hours_saturday")?.value;
    const sunday = settings?.find((s) => s.key === "opening_hours_sunday")?.value;

    const ranges = [weekdays, saturday, sunday]
      .map((v) => (v ? parseOpeningHours(v) : null))
      .filter(Boolean) as { start: number; end: number }[];

    if (ranges.length === 0) {
      const def = getDefaultRange();
      return generateTimeSlots(def.start, def.end);
    }

    // Use the widest range to allow all possible times
    const earliest = Math.min(...ranges.map((r) => r.start));
    const latest = Math.max(...ranges.map((r) => r.end));

    return generateTimeSlots(earliest, latest);
  }, [settings]);
}

interface TimeSelectProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  className?: string;
  hideIcon?: boolean;
}

export function TimeSelect({
  value,
  onChange,
  placeholder = "Select time",
  className,
  hideIcon = false,
}: TimeSelectProps) {
  const timeSlots = useAvailableTimeSlots();

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={cn("w-full", className)}>
        <div className="flex items-center gap-2 flex-1 min-w-0">
          {!hideIcon && <Clock className="h-4 w-4 text-muted-foreground shrink-0" />}
          <SelectValue placeholder={placeholder} />
        </div>
      </SelectTrigger>
      <SelectContent className="max-h-[300px]">
        {timeSlots.map((slot) => (
          <SelectItem key={slot} value={slot}>
            {slot}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
