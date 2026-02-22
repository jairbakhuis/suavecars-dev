/**
 * Tiered Rental Pricing Utility
 * 
 * Calculates rental cost using monthly (30 days), weekly (7 days), and daily rates.
 * Falls back to daily rate if weekly/monthly rates are not set.
 * 
 * Example: 38 days = 1 month (30d) + 1 week (7d) + 1 day
 */

export interface TieredRates {
  dailyRate: number;
  weeklyRate?: number | null;
  monthlyRate?: number | null;
}

export interface TieredPricingBreakdown {
  months: number;
  weeks: number;
  days: number;
  monthlyTotal: number;
  weeklyTotal: number;
  dailyTotal: number;
  rentalTotal: number;
  /** Effective daily average for display purposes */
  effectiveDailyRate: number;
}

const MONTH_DAYS = 30;
const WEEK_DAYS = 7;

/**
 * Calculate the tiered rental breakdown for a given number of days.
 * 
 * Logic:
 * - If monthlyRate is set and days >= 30, use monthly rate for full months
 * - If weeklyRate is set and remaining days >= 7, use weekly rate for full weeks
 * - Remaining days use daily rate
 * - If weekly/monthly rates are not set (0 or null), fall back to daily rate for those periods
 */
export function calculateTieredPricing(
  totalDays: number,
  rates: TieredRates
): TieredPricingBreakdown {
  const { dailyRate, weeklyRate, monthlyRate } = rates;
  
  let remaining = totalDays;
  let months = 0;
  let weeks = 0;
  let days = 0;

  // Use monthly rate if available and beneficial
  const effectiveMonthlyRate = monthlyRate && monthlyRate > 0 ? monthlyRate : null;
  const effectiveWeeklyRate = weeklyRate && weeklyRate > 0 ? weeklyRate : null;

  if (effectiveMonthlyRate && remaining >= MONTH_DAYS) {
    months = Math.floor(remaining / MONTH_DAYS);
    remaining = remaining % MONTH_DAYS;
  }

  if (effectiveWeeklyRate && remaining >= WEEK_DAYS) {
    weeks = Math.floor(remaining / WEEK_DAYS);
    remaining = remaining % WEEK_DAYS;
  }

  days = remaining;

  const monthlyTotal = months * (effectiveMonthlyRate || dailyRate * MONTH_DAYS);
  const weeklyTotal = weeks * (effectiveWeeklyRate || dailyRate * WEEK_DAYS);
  const dailyTotal = days * dailyRate;
  const rentalTotal = monthlyTotal + weeklyTotal + dailyTotal;

  return {
    months,
    weeks,
    days,
    monthlyTotal,
    weeklyTotal,
    dailyTotal,
    rentalTotal,
    effectiveDailyRate: totalDays > 0 ? rentalTotal / totalDays : dailyRate,
  };
}

/**
 * Build a human-readable description of the tiered pricing breakdown.
 * e.g. "1 month + 1 week + 3 days"
 */
export function formatTieredBreakdown(breakdown: TieredPricingBreakdown): string {
  const parts: string[] = [];
  if (breakdown.months > 0) {
    parts.push(`${breakdown.months} month${breakdown.months !== 1 ? "s" : ""}`);
  }
  if (breakdown.weeks > 0) {
    parts.push(`${breakdown.weeks} week${breakdown.weeks !== 1 ? "s" : ""}`);
  }
  if (breakdown.days > 0) {
    parts.push(`${breakdown.days} day${breakdown.days !== 1 ? "s" : ""}`);
  }
  return parts.join(" + ") || "0 days";
}
