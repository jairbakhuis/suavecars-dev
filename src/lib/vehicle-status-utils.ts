import { format, isToday, isPast, parseISO } from "date-fns";

/**
 * Check if a vehicle with maintenance/reserved status has expired its end date.
 * If expired, the frontend should treat it as available without waiting for cron.
 */
export function isStatusExpired(vehicle: { status: string; status_end_date: string | null }): boolean {
  if (!["maintenance", "reserved"].includes(vehicle.status)) return false;
  if (!vehicle.status_end_date) return false;
  const endDate = parseISO(vehicle.status_end_date);
  // Expired if end date is before today (not including today)
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return endDate < today;
}

/**
 * Get the effective status of a vehicle, accounting for expired status dates.
 */
export function getEffectiveStatus(vehicle: { status: string; status_end_date: string | null }): string {
  if (isStatusExpired(vehicle)) return "available";
  return vehicle.status;
}

/**
 * Check if a vehicle is available for a given rental period, considering status date ranges.
 * This is a client-side equivalent of the DB function is_vehicle_available().
 */
export function isVehicleAvailableForDates(
  vehicle: { status: string; status_start_date: string | null; status_end_date: string | null; is_placeholder?: boolean | null },
  rentalStart: Date,
  rentalEnd: Date
): boolean {
  // Placeholder vehicles are always available — they bypass all conflict checks.
  if (vehicle.is_placeholder) return true;
  if (!["maintenance", "reserved"].includes(vehicle.status)) return true;
  
  // If expired, treat as available
  if (vehicle.status_end_date) {
    const endDate = parseISO(vehicle.status_end_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (endDate < today) return true;
  }

  // No end date = indefinitely blocked
  if (!vehicle.status_end_date) return false;

  const statusStart = vehicle.status_start_date ? parseISO(vehicle.status_start_date) : new Date();
  const statusEnd = parseISO(vehicle.status_end_date);

  // Check overlap: rental_start <= status_end AND rental_end >= status_start
  const rentalStartDate = new Date(rentalStart);
  rentalStartDate.setHours(0, 0, 0, 0);
  const rentalEndDate = new Date(rentalEnd);
  rentalEndDate.setHours(0, 0, 0, 0);

  return !(rentalStartDate <= statusEnd && rentalEndDate >= statusStart);
}

/**
 * Get a display label for the vehicle status badge.
 */
export function getStatusBadgeLabel(vehicle: { status: string; status_end_date: string | null; status_start_date: string | null }): string {
  if (!["maintenance", "reserved"].includes(vehicle.status)) return vehicle.status;
  
  if (isStatusExpired(vehicle)) return "available";

  if (!vehicle.status_end_date) return vehicle.status;

  const endDate = parseISO(vehicle.status_end_date);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  if (isToday(endDate)) {
    return `${vehicle.status} · ends today`;
  }
  
  if (endDate < today) {
    return `${vehicle.status} · overdue`;
  }

  return `${vehicle.status} · until ${format(endDate, "MMM d")}`;
}

/**
 * Check if the status end date is overdue (past but not cleared by cron yet).
 */
export function isStatusOverdue(vehicle: { status: string; status_end_date: string | null }): boolean {
  if (!["maintenance", "reserved"].includes(vehicle.status)) return false;
  if (!vehicle.status_end_date) return false;
  const endDate = parseISO(vehicle.status_end_date);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return endDate < today;
}
