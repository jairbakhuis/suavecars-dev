/**
 * Rental Pricing Utility
 * 
 * Calculates rental cost using daily rate with optional discount percentages
 * for weekly (7+ days) and monthly (30+ days) rentals.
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

export interface DiscountRates {
  dailyRate: number;
  weeklyDiscountPct?: number | null;
  monthlyDiscountPct?: number | null;
}

export interface RentalRateResult {
  /** The effective daily rate after discount */
  applicableRate: number;
  /** Total rental cost (after discount) */
  total: number;
  /** Full-rate total (before tiered discount) */
  fullRateTotal: number;
  /** Tiered discount amount */
  tieredDiscountAmount: number;
  /** Human-readable tier label */
  tierLabel: string;
  /** Number of rental days */
  days: number;
  /** Discount percentage applied (0 if none) */
  discountPct: number;
}

/**
 * Calculate rental rate based on daily rate and optional discount percentages.
 * 
 * - 30+ days: monthly discount applies (if set)
 * - 7-29 days: weekly discount applies (if set)
 * - Otherwise: daily rate with no discount
 */
export function calculateRentalRate(
  dayRate: number,
  days: number,
  weeklyDiscountPct?: number | null,
  monthlyDiscountPct?: number | null,
): RentalRateResult {
  let applicableRate = dayRate;
  let tierLabel = "Daily rate";
  let discountPct = 0;

  if (days >= 30 && monthlyDiscountPct && monthlyDiscountPct > 0) {
    applicableRate = dayRate * (1 - monthlyDiscountPct / 100);
    tierLabel = `Monthly rate (${monthlyDiscountPct}% off)`;
    discountPct = monthlyDiscountPct;
  } else if (days >= 7 && weeklyDiscountPct && weeklyDiscountPct > 0) {
    applicableRate = dayRate * (1 - weeklyDiscountPct / 100);
    tierLabel = `Weekly rate (${weeklyDiscountPct}% off)`;
    discountPct = weeklyDiscountPct;
  }

  const rateRounded = Math.round(applicableRate * 100) / 100;
  const total = Math.round(rateRounded * days * 100) / 100;
  const fullRateTotal = Math.round(dayRate * days * 100) / 100;
  const tieredDiscountAmount = Math.round((fullRateTotal - total) * 100) / 100;

  return { applicableRate: rateRounded, total, fullRateTotal, tieredDiscountAmount, tierLabel, days, discountPct };
}

// Legacy compatibility: TieredRates maps to DiscountRates
export type TieredRates = DiscountRates;

export interface TieredPricingBreakdown {
  months: number;
  weeks: number;
  days: number;
  monthlyTotal: number;
  weeklyTotal: number;
  dailyTotal: number;
  rentalTotal: number;
  /** Full-rate total before tiered discount */
  fullRateTotal: number;
  /** Tiered discount amount (weekly/monthly) */
  tieredDiscountAmount: number;
  effectiveDailyRate: number;
  /** Tier label for display */
  tierLabel: string;
  /** Discount percentage applied */
  discountPct: number;
}

/**
 * Calculate tiered pricing using discount percentages.
 * Now uses a flat discount model instead of per-period splitting.
 */
export function calculateTieredPricing(
  totalDays: number,
  rates: DiscountRates
): TieredPricingBreakdown {
  const result = calculateRentalRate(
    rates.dailyRate,
    totalDays,
    rates.weeklyDiscountPct,
    rates.monthlyDiscountPct
  );

  return {
    months: 0,
    weeks: 0,
    days: totalDays,
    monthlyTotal: 0,
    weeklyTotal: 0,
    dailyTotal: result.total,
    rentalTotal: result.total,
    fullRateTotal: result.fullRateTotal,
    tieredDiscountAmount: result.tieredDiscountAmount,
    effectiveDailyRate: result.applicableRate,
    tierLabel: result.tierLabel,
    discountPct: result.discountPct,
  };
}

/**
 * Build a human-readable description of the pricing.
 */
export function formatTieredBreakdown(breakdown: TieredPricingBreakdown): string {
  if (breakdown.discountPct > 0) {
    return `${breakdown.days} day${breakdown.days !== 1 ? "s" : ""} — ${breakdown.tierLabel}`;
  }
  return `${breakdown.days} day${breakdown.days !== 1 ? "s" : ""}`;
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
  /** Full-rate rental subtotal before tiered discount */
  fullRateRentalSubtotal: number;
  /** Tiered discount amount (weekly/monthly percentage) */
  tieredDiscountAmount: number;
  /** Tier label for display (e.g. "Weekly rate — 10% off") */
  tieredDiscountLabel: string;
  /** Tiered discount percentage */
  tieredDiscountPct: number;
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

export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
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
  weeklyDiscountPct,
  monthlyDiscountPct,
  pickupFee = 0,
  dropoffFee = 0,
  extrasTotal = 0,
  discountAmount = 0,
  taxRate = 0,
  ratesIncludeTax = false,
  seasons = [],
  // Legacy support
  weeklyRate,
  monthlyRate,
}: {
  startDate: Date;
  endDate: Date;
  gracePeriodHours?: number;
  dailyRate: number;
  weeklyDiscountPct?: number | null;
  monthlyDiscountPct?: number | null;
  pickupFee?: number;
  dropoffFee?: number;
  extrasTotal?: number;
  discountAmount?: number;
  taxRate?: number;
  ratesIncludeTax?: boolean;
  seasons?: SeasonRateInput[];
  /** @deprecated use weeklyDiscountPct */
  weeklyRate?: number | null;
  /** @deprecated use monthlyDiscountPct */
  monthlyRate?: number | null;
}): ReservationPricingBreakdown {
  const rentalDays = calculateRentalDays(startDate, endDate, gracePeriodHours);
  const tiered = calculateTieredPricing(rentalDays, {
    dailyRate,
    weeklyDiscountPct,
    monthlyDiscountPct,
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

  // Use full rate for rental subtotal, tiered discount shown separately
  const fullRateRentalSubtotal = roundCurrency(tiered.fullRateTotal);
  const tieredDiscountAmt = roundCurrency(tiered.tieredDiscountAmount);
  const baseRentalSubtotal = roundCurrency(tiered.rentalTotal);
  const roundedSeasonalAdjustment = roundCurrency(seasonalAdjustment);
  const rentalSubtotal = roundCurrency(baseRentalSubtotal + roundedSeasonalAdjustment);
  
  // Subtotal before discount uses full rate + seasonal + fees + extras
  const fullRentalWithSeasonal = roundCurrency(fullRateRentalSubtotal + roundedSeasonalAdjustment);
  const subtotalBeforeDiscount = roundCurrency(fullRentalWithSeasonal + pickupFee + dropoffFee + extrasTotal);
  
  // Total discount shown in the UI = tiered discount + manual discounts
  const safeDiscountAmount = roundCurrency(Math.max(0, discountAmount));
  const totalDiscountAmount = roundCurrency(tieredDiscountAmt + safeDiscountAmount);
  const subtotalAfterDiscount = roundCurrency(Math.max(0, subtotalBeforeDiscount - totalDiscountAmount));

  // rentalSubtotal already includes any tiered discount.
  // Only subtract additional/manual discounts here to avoid double-counting.
  const taxableAmount = roundCurrency(Math.max(0, rentalSubtotal + roundCurrency(extrasTotal) - safeDiscountAmount));
  const nonTaxableAmount = roundCurrency(pickupFee + dropoffFee);

  let finalTotal: number;
  let finalTaxAmount: number;

  if (ratesIncludeTax && taxRate > 0) {
    // Tax-inclusive: taxable amount already includes tax, non-taxable is added on top
    finalTotal = roundCurrency(taxableAmount + nonTaxableAmount);
    const extracted = extractTaxFromInclusive(taxableAmount, taxRate);
    finalTaxAmount = extracted.tax;
  } else {
    const taxResult = calculateTax(taxableAmount, taxRate, false);
    finalTaxAmount = taxResult.taxAmount;
    finalTotal = roundCurrency(taxResult.total + nonTaxableAmount);
  }

  return {
    rentalDays,
    baseRentalSubtotal,
    fullRateRentalSubtotal,
    tieredDiscountAmount: tieredDiscountAmt,
    tieredDiscountLabel: tiered.tierLabel,
    tieredDiscountPct: tiered.discountPct,
    seasonalAdjustment: roundedSeasonalAdjustment,
    rentalSubtotal,
    pickupFee: roundCurrency(pickupFee),
    dropoffFee: roundCurrency(dropoffFee),
    extrasTotal: roundCurrency(extrasTotal),
    discountAmount: safeDiscountAmount,
    subtotalBeforeDiscount,
    subtotalAfterDiscount,
    taxAmount: roundCurrency(finalTaxAmount),
    total: roundCurrency(finalTotal),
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
 */
export function calculateTax(amount: number, taxRate: number, inclusive: boolean = false): TaxCalculation {
  if (taxRate <= 0) {
    return { subtotal: amount, taxAmount: 0, total: amount };
  }

  if (inclusive) {
    const taxAmount = amount * taxRate / (100 + taxRate);
    const subtotal = amount - taxAmount;
    return {
      subtotal: Math.round(subtotal * 100) / 100,
      taxAmount: Math.round(taxAmount * 100) / 100,
      total: amount,
    };
  } else {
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
 * Extract the tax component from a tax-inclusive amount.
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
  const exTax = Math.round((inclusiveAmount - taxRounded) * 100) / 100;
  return { exTax, tax: taxRounded, total: inclusiveAmount };
}
