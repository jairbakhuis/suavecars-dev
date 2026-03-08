export type ExceptionTargetType = "extra" | "fuel";
export type ExceptionType = "free" | "fixed_price" | "percentage_off" | "fuel_tolerance";

export interface CustomerException {
  id: string;
  tenant_id: string;
  client_id: string;
  rental_extra_id: string | null;
  target_type: ExceptionTargetType;
  exception_type: ExceptionType;
  custom_price: number | null;
  discount_percentage: number | null;
  fuel_tolerance_eighths: number | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ResolvedPrice {
  price: number;
  originalPrice: number;
  exception: CustomerException | null;
  label: string | null;
  savings: number;
}

export interface ResolvedFuelCharge {
  charge: number;
  originalCharge: number;
  exception: CustomerException | null;
  label: string | null;
  savings: number;
  toleranceApplied: number; // how many eighths were tolerated
}

/**
 * Single source of truth for resolving customer exception pricing for extras.
 * Pure function — no DB calls.
 */
export function resolveCustomerPrice(
  exceptions: CustomerException[],
  extraId: string,
  normalPrice: number
): ResolvedPrice {
  const rule = exceptions.find(
    (e) => e.target_type === "extra" && e.rental_extra_id === extraId && e.is_active
  );

  if (!rule) {
    return {
      price: normalPrice,
      originalPrice: normalPrice,
      exception: null,
      label: null,
      savings: 0,
    };
  }

  let price = normalPrice;
  let label = "";

  switch (rule.exception_type) {
    case "free":
      price = 0;
      label = "FREE (waived)";
      break;
    case "fixed_price":
      price = rule.custom_price ?? 0;
      label = "Custom rate";
      break;
    case "percentage_off":
      const pct = rule.discount_percentage ?? 0;
      price = normalPrice * (1 - pct / 100);
      label = `${pct}% off`;
      break;
  }

  // Round to 2 decimal places
  price = Math.round(price * 100) / 100;

  return {
    price,
    originalPrice: normalPrice,
    exception: rule,
    label,
    savings: Math.round((normalPrice - price) * 100) / 100,
  };
}

/**
 * Resolve fuel charge for a customer based on their fuel exception.
 * 
 * @param exceptions - All exceptions for this customer
 * @param fuelDifferenceEighths - How many 1/8 increments the fuel dropped
 * @param fuelPricePerEighth - Price per 1/8 tank
 * @returns Resolved fuel charge with exception info
 */
export function resolveCustomerFuelCharge(
  exceptions: CustomerException[],
  fuelDifferenceEighths: number,
  fuelPricePerEighth: number
): ResolvedFuelCharge {
  const originalCharge = fuelDifferenceEighths * fuelPricePerEighth;

  const rule = exceptions.find(
    (e) => e.target_type === "fuel" && e.is_active
  );

  if (!rule || fuelDifferenceEighths <= 0) {
    return {
      charge: originalCharge,
      originalCharge,
      exception: fuelDifferenceEighths <= 0 ? null : rule ?? null,
      label: null,
      savings: 0,
      toleranceApplied: 0,
    };
  }

  if (rule.exception_type === "free") {
    return {
      charge: 0,
      originalCharge,
      exception: rule,
      label: "Fuel waived",
      savings: Math.round(originalCharge * 100) / 100,
      toleranceApplied: fuelDifferenceEighths,
    };
  }

  if (rule.exception_type === "fuel_tolerance") {
    const tolerance = rule.fuel_tolerance_eighths ?? 0;
    const chargeableEighths = Math.max(0, fuelDifferenceEighths - tolerance);
    const charge = Math.round(chargeableEighths * fuelPricePerEighth * 100) / 100;

    if (fuelDifferenceEighths <= tolerance) {
      return {
        charge: 0,
        originalCharge,
        exception: rule,
        label: `Within ${tolerance}/8 tolerance`,
        savings: Math.round(originalCharge * 100) / 100,
        toleranceApplied: fuelDifferenceEighths,
      };
    }

    return {
      charge,
      originalCharge,
      exception: rule,
      label: `${tolerance}/8 tolerance applied`,
      savings: Math.round((originalCharge - charge) * 100) / 100,
      toleranceApplied: tolerance,
    };
  }

  return {
    charge: originalCharge,
    originalCharge,
    exception: null,
    label: null,
    savings: 0,
    toleranceApplied: 0,
  };
}

/**
 * Get human-readable exception description for display
 */
export function formatExceptionPrice(
  exception: CustomerException,
  normalPrice: number,
  isDaily: boolean
): string {
  if (exception.target_type === "fuel") {
    if (exception.exception_type === "free") {
      return "Fuel waived";
    }
    if (exception.exception_type === "fuel_tolerance") {
      return `${exception.fuel_tolerance_eighths}/8 tolerance`;
    }
    return "—";
  }

  const suffix = isDaily ? "/day" : " flat";
  switch (exception.exception_type) {
    case "free":
      return "FREE (waived)";
    case "fixed_price":
      return `$${(exception.custom_price ?? 0).toFixed(2)}${suffix}`;
    case "percentage_off":
      const pct = exception.discount_percentage ?? 0;
      const discountedPrice = normalPrice * (1 - pct / 100);
      return `${pct}% off → $${discountedPrice.toFixed(2)}${suffix}`;
    default:
      return `$${normalPrice.toFixed(2)}${suffix}`;
  }
}

/**
 * Calculate savings amount
 */
export function calculateSavings(
  exception: CustomerException,
  normalPrice: number
): number {
  if (exception.target_type === "fuel") {
    // For fuel exceptions, savings depend on actual fuel difference which we don't know here
    return 0;
  }
  const resolved = resolveCustomerPrice([exception], exception.rental_extra_id!, normalPrice);
  return resolved.savings;
}
