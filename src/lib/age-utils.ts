/**
 * Calculate age from date of birth using proper date math.
 * Returns the floor of the age in years.
 */
export function calculateAge(dob: Date | string): number {
  const birthDate = typeof dob === "string" ? new Date(dob + (dob.includes("T") ? "" : "T00:00:00")) : dob;
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
}

/**
 * Validate minimum age requirement.
 * Returns null if valid, or error message if invalid.
 * If minimumAge is null/undefined/0, validation is skipped.
 */
export function validateMinimumAge(
  dob: Date | string | null | undefined,
  minimumAge: number | null | undefined
): string | null {
  if (!minimumAge || minimumAge <= 0) return null;
  if (!dob) return `Date of birth is required. You must be at least ${minimumAge} years old to rent a vehicle.`;
  const age = calculateAge(dob);
  if (age < minimumAge) {
    return `You must be at least ${minimumAge} years old to rent a vehicle.`;
  }
  return null;
}
