import { addHours, setHours, setMinutes, addDays, isAfter, startOfDay } from "date-fns";

/**
 * Calculate the buffered end time for a reservation, taking into account
 * operational buffer hours and location opening/closing times.
 * 
 * If the buffer pushes availability past the closing time, the vehicle
 * becomes available at the next day's opening time.
 */
export function getBufferedEndTime(
  reservationEnd: Date,
  bufferHours: number,
  closingTime?: string | null,
  openingTime?: string | null
): Date {
  if (!bufferHours || bufferHours <= 0) return reservationEnd;

  const bufferedEnd = addHours(reservationEnd, bufferHours);

  if (closingTime) {
    const [closeH, closeM] = closingTime.split(":").map(Number);
    const closingToday = setMinutes(setHours(startOfDay(reservationEnd), closeH), closeM || 0);

    if (isAfter(bufferedEnd, closingToday)) {
      // Buffer pushes past closing → vehicle available next day at opening
      const [openH, openM] = (openingTime || "08:00").split(":").map(Number);
      const nextDayOpening = setMinutes(setHours(addDays(startOfDay(reservationEnd), 1), openH), openM || 0);
      return nextDayOpening;
    }
  }

  return bufferedEnd;
}

/**
 * Check if a proposed start time conflicts with a reservation's buffered end time.
 */
export function hasBufferConflict(
  proposedStart: Date,
  reservationEnd: Date,
  bufferHours: number,
  closingTime?: string | null,
  openingTime?: string | null
): boolean {
  const bufferedEnd = getBufferedEndTime(reservationEnd, bufferHours, closingTime, openingTime);
  return proposedStart < bufferedEnd;
}
