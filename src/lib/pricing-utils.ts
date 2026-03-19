/**
 * Tiered Rental Pricing Utility
 * 
 * Calculates rental cost using monthly (30 days), weekly (7 days), and daily rates.
 * Falls back to daily rate if weekly/monthly rates are not set.
 * 
 * Example: 38 days = 1 month (30d) + 1 week (7d) + 1 day
 */

/**
 * Calculate the number of billable rental days based on 24-hour cycles.
 * 
 * Every started 24-hour block counts as a full rental day.
 * An optional grace period (in hours) allows a buffer before charging an extra day.
 * 
 * @param startDate - Pickup date/time
 * @param endDate - Return date/time
 * @param gracePeriodHours - Number of grace hours before charging an extra day (default: 0)
 * @returns Number of billable rental days (minimum 1)
 */
export function calculateRentalDays(
  startDate: Date,
  endDate: Date,
  gracePeriodHours: number = 0
): number {
  const diffMs = endDate.getTime() - startDate.getTime();
  if (diffMs <= 0) return 1;

  const totalHours = diffMs / (1000 * 60 * 60);
  const fullDays = Math.floor(totalHours / 24);
  const remainingHours = totalHours - fullDays * 24;

  // If remaining hours exceed the grace period, charge an extra day
  if (remainingHours > gracePeriodHours) {
    return Math.max(1, fullDays + 1);
  }

  return Math.max(1, fullDays);
}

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

export interface SeasonRateInput {
  start_date: string;
  end_date: string;
  rate_multiplier: number;
  is_active?: boolean | null;
}

export interface ReservationPricingBreakdown {
  rentalDays: number;
  baseRentalSubtotal: number;
  seasonalAdjustment: number;
  rentalSubtotal: number;
  pickupFee: number;
  dropoffFee: number;
  extrasTotal: number;
  discountAmount: number;
  subtotalBeforeDiscount: number;
  subtotalAfterDiscount: number;
  taxAmount: number;
  total: number;
}

const MONTH_DAYS = 30;
const WEEK_DAYS = 7;

export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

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

export function getSeasonMultiplierForDate(seasons: SeasonRateInput[], date: Date): number {
  const dateStr = date.toISOString().split("T")[0];
  const activeSeason = seasons.find(
    (season) => (season.is_active ?? true) && dateStr >= season.start_date && dateStr <= season.end_date
  );

  return activeSeason?.rate_multiplier ?? 1;
}

export function calculateReservationPricing({
  startDate,
  endDate,
  gracePeriodHours = 0,
  dailyRate,
  weeklyRate,
  monthlyRate,
  pickupFee = 0,
  dropoffFee = 0,
  extrasTotal = 0,
  discountAmount = 0,
  taxRate = 0,
  ratesIncludeTax = false,
  seasons = [],
}: {
  startDate: Date;
  endDate: Date;
  gracePeriodHours?: number;
  dailyRate: number;
  weeklyRate?: number | null;
  monthlyRate?: number | null;
  pickupFee?: number;
  dropoffFee?: number;
  extrasTotal?: number;
  discountAmount?: number;
  taxRate?: number;
  ratesIncludeTax?: boolean;
  seasons?: SeasonRateInput[];
}): ReservationPricingBreakdown {
  const rentalDays = calculateRentalDays(startDate, endDate, gracePeriodHours);
  const tiered = calculateTieredPricing(rentalDays, {
    dailyRate,
    weeklyRate,
    monthlyRate,
  });

  let seasonalAdjustment = 0;
  if (rentalDays > 0 && seasons.length > 0) {
    let totalMultiplier = 0;

    for (let i = 0; i < rentalDays; i += 1) {
      const currentDate = new Date(startDate);
      currentDate.setDate(startDate.getDate() + i);
      totalMultiplier += getSeasonMultiplierForDate(seasons, currentDate);
    }

    const averageMultiplier = totalMultiplier / rentalDays;
    if (averageMultiplier !== 1) {
      seasonalAdjustment = tiered.rentalTotal * (averageMultiplier - 1);
    }
  }

  const baseRentalSubtotal = roundCurrency(tiered.rentalTotal);
  const roundedSeasonalAdjustment = roundCurrency(seasonalAdjustment);
  const rentalSubtotal = roundCurrency(baseRentalSubtotal + roundedSeasonalAdjustment);
  const subtotalBeforeDiscount = roundCurrency(rentalSubtotal + pickupFee + dropoffFee + extrasTotal);
  const safeDiscountAmount = roundCurrency(Math.max(0, discountAmount));
  const subtotalAfterDiscount = roundCurrency(Math.max(0, subtotalBeforeDiscount - safeDiscountAmount));
  const taxResult = calculateTax(subtotalAfterDiscount, taxRate, ratesIncludeTax);

  return {
    rentalDays,
    baseRentalSubtotal,
    seasonalAdjustment: roundedSeasonalAdjustment,
    rentalSubtotal,
    pickupFee: roundCurrency(pickupFee),
    dropoffFee: roundCurrency(dropoffFee),
    extrasTotal: roundCurrency(extrasTotal),
    discountAmount: safeDiscountAmount,
    subtotalBeforeDiscount,
    subtotalAfterDiscount,
    taxAmount: roundCurrency(taxResult.taxAmount),
    total: roundCurrency(taxResult.total),
  };
}

/**
 * Tax calculation result
 */
export interface TaxCalculation {
  subtotal: number;
  taxAmount: number;
  total: number;
}

export interface InvoicePricingBreakdown {
  subtotalBeforeDiscount: number;
  discountAmount: number;
  subtotalAfterDiscount: number;
  taxAmount: number;
  total: number;
}

/**
 * Calculate tax amounts, supporting both exclusive and inclusive modes.
 *
 * Exclusive (default): subtotal is pre-tax, tax = subtotal × rate%, total = subtotal + tax
 * Inclusive: amount already includes tax, tax = amount × rate / (100 + rate), subtotal = amount - tax
 *
 * @param amount - The base amount (subtotal if exclusive, total if inclusive)
 * @param taxRate - Tax rate as a percentage (e.g. 21 for 21%)
 * @param inclusive - Whether the amount already includes tax
 */
export function calculateTax(amount: number, taxRate: number, inclusive: boolean = false): TaxCalculation {
  if (taxRate <= 0) {
    return { subtotal: amount, taxAmount: 0, total: amount };
  }

  if (inclusive) {
    // amount IS the total (rates include tax)
    const taxAmount = amount * taxRate / (100 + taxRate);
    const subtotal = amount - taxAmount;
    return {
      subtotal: Math.round(subtotal * 100) / 100,
      taxAmount: Math.round(taxAmount * 100) / 100,
      total: amount,
    };
  } else {
    // amount IS the subtotal (rates exclude tax)
    const taxAmount = amount * (taxRate / 100);
    return {
      subtotal: amount,
      taxAmount: Math.round(taxAmount * 100) / 100,
      total: Math.round((amount + taxAmount) * 100) / 100,
    };
  }
}

/**
 * Normalize stored invoice/reservation pricing into a single consistent breakdown.
 * Prefers stored subtotal/tax fields and only falls back to reverse-deriving from total
 * for legacy records that predate the subtotal/tax separation.
 */
export function buildInvoicePricingBreakdown({
  subtotalBeforeDiscount,
  discountAmount,
  taxAmount,
  totalAmount,
  taxRate,
  ratesIncludeTax,
}: {
  subtotalBeforeDiscount?: number | null;
  discountAmount?: number | null;
  taxAmount?: number | null;
  totalAmount?: number | null;
  taxRate?: number;
  ratesIncludeTax?: boolean;
}): InvoicePricingBreakdown {
  const roundCurrency = (value: number) => Math.round(value * 100) / 100;

  const safeDiscount = roundCurrency(Math.max(0, discountAmount || 0));
  const safeTotal = roundCurrency(Math.max(0, totalAmount || 0));
  const hasStoredSubtotal = subtotalBeforeDiscount !== undefined && subtotalBeforeDiscount !== null;
  const hasStoredTax = taxAmount !== undefined && taxAmount !== null;

  if (hasStoredSubtotal) {
    const safeSubtotalBeforeDiscount = roundCurrency(Math.max(0, subtotalBeforeDiscount || 0));
    const safeSubtotalAfterDiscount = roundCurrency(Math.max(0, safeSubtotalBeforeDiscount - safeDiscount));
    const safeTax = hasStoredTax
      ? roundCurrency(Math.max(0, taxAmount || 0))
      : roundCurrency(Math.max(0, safeTotal - safeSubtotalAfterDiscount));
    const resolvedTotal = safeTotal > 0
      ? safeTotal
      : roundCurrency(safeSubtotalAfterDiscount + safeTax);

    return {
      subtotalBeforeDiscount: safeSubtotalBeforeDiscount,
      discountAmount: safeDiscount,
      subtotalAfterDiscount: safeSubtotalAfterDiscount,
      taxAmount: safeTax,
      total: resolvedTotal,
    };
  }

  const normalizedTaxRate = taxRate || 0;
  const legacyTax = hasStoredTax ? roundCurrency(Math.max(0, taxAmount || 0)) : 0;
  const legacySubtotalAfterDiscount = normalizedTaxRate > 0 && ratesIncludeTax
    ? roundCurrency(safeTotal / (1 + normalizedTaxRate / 100))
    : roundCurrency(Math.max(0, safeTotal - legacyTax));
  const resolvedLegacyTax = hasStoredTax
    ? legacyTax
    : roundCurrency(Math.max(0, safeTotal - legacySubtotalAfterDiscount));

  return {
    subtotalBeforeDiscount: roundCurrency(legacySubtotalAfterDiscount + safeDiscount),
    discountAmount: safeDiscount,
    subtotalAfterDiscount: legacySubtotalAfterDiscount,
    taxAmount: resolvedLegacyTax,
    total: safeTotal,
  };
}

/**
 * Extract the tax component from a tax-inclusive amount using backwards calculation.
 * 
 * Formula: tax = total - (total / (1 + rate/100))
 * Guarantees: exTax + tax === total (no rounding drift)
 *
 * @param inclusiveAmount - The all-in price that already includes tax
 * @param taxRate - Tax rate as a percentage (e.g. 9 for 9%)
 * @returns { exTax, tax, total } where exTax + tax === total
 */
export function extractTaxFromInclusive(
  inclusiveAmount: number,
  taxRate: number
): { exTax: number; tax: number; total: number } {
  if (taxRate <= 0 || inclusiveAmount === 0) {
    return { exTax: inclusiveAmount, tax: 0, total: inclusiveAmount };
  }
  const tax = inclusiveAmount - inclusiveAmount / (1 + taxRate / 100);
  const taxRounded = Math.round(tax * 100) / 100;
  // Derive exTax from total - tax to guarantee sum equality
  const exTax = Math.round((inclusiveAmount - taxRounded) * 100) / 100;
  return { exTax, tax: taxRounded, total: inclusiveAmount };
}
