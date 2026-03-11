import { format } from "date-fns";

/**
 * Combine a Date (date-only) with a time string "HH:MM" into a full Date with the correct time.
 * 
 * IMPORTANT: Uses Date.UTC to ensure the intended local time is stored as UTC.
 * This prevents timezone shifts when dates are serialized with toISOString()
 * or displayed in different timezone contexts (e.g., server-side PDF generation).
 * 
 * Example: User picks March 10 + 09:00 → stored as 2026-03-10T09:00:00.000Z
 */
export function combineDateAndTime(date: Date, time: string): Date {
  const [hours, minutes] = time.split(":").map(Number);
  // Extract the LOCAL calendar date components, then create a UTC date
  // so that toISOString() preserves the intended time
  const combined = new Date(Date.UTC(
    date.getFullYear(), date.getMonth(), date.getDate(),
    hours, minutes, 0, 0
  ));
  return combined;
}

/**
 * Format a reservation date/time for display using UTC components.
 * This ensures times are displayed consistently regardless of viewer timezone,
 * since we store intended local times as UTC.
 * 
 * Uses date-fns format but shifts the date so format() outputs UTC values.
 */
export function formatReservationDateTime(date: Date | string, fmt: string = "PPP 'at' HH:mm"): string {
  const d = typeof date === "string" ? new Date(date) : date;
  // Shift to make format() (which uses local TZ) output UTC values
  const utcDate = new Date(d.getTime() + d.getTimezoneOffset() * 60000);
  return format(utcDate, fmt);
}

/**
 * Convert a local Date to an ISO string that preserves the local calendar date
 * components as UTC. Use this instead of date.toISOString() when the date 
 * was constructed from a calendar picker (which gives local midnight).
 * 
 * Example: For UTC-4, March 10 local midnight = March 9 20:00 UTC
 *   toISOString() → "2026-03-09T20:00:00.000Z" ← wrong calendar date!
 *   toLocalDateString() → "2026-03-10" ← correct calendar date
 */
export function toLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parse a date string (YYYY-MM-DD or ISO) and return a Date at local midnight
 * for that calendar date. This ensures consistent behavior with date-fns format()
 * and DayPicker which both use local timezone.
 * 
 * Previously returned UTC midnight, which caused date display shifts in
 * negative UTC offset timezones (e.g., UTC-4 would show previous day).
 */
export function parseCalendarDate(dateStr: string): Date {
  // Handle both "2026-03-10" and "2026-03-10T04:00:00.000Z" formats
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    // Use local midnight so format() and DayPicker work correctly
    return new Date(parseInt(match[1]), parseInt(match[2]) - 1, parseInt(match[3]));
  }
  return new Date(dateStr);
}

/**
 * Format a UTC date (from parseCalendarDate) for display using its UTC components.
 * This prevents timezone shifts when formatting dates that were parsed from YYYY-MM-DD strings.
 * 
 * Use this instead of format() or formatReservationDateTime() for dates from parseCalendarDate().
 */
export function formatUTCCalendarDate(date: Date, fmt: string = "PPP"): string {
  // Create a local date from UTC components so date-fns format() outputs the correct calendar date
  const localDate = new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return format(localDate, fmt);
}
