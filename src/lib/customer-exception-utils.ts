export interface CustomerException {
  id: string;
  tenant_id: string;
  client_id: string;
  rental_extra_id: string;
  exception_type: "free" | "fixed_price" | "percentage_off";
  custom_price: number | null;
  discount_percentage: number | null;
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

/**
 * Single source of truth for resolving customer exception pricing.
 * Pure function — no DB calls.
 */
export function resolveCustomerPrice(
  exceptions: CustomerException[],
  extraId: string,
  normalPrice: number
): ResolvedPrice {
  const rule = exceptions.find(
    (e) => e.rental_extra_id === extraId && e.is_active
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
 * Get human-readable exception description for display
 */
export function formatExceptionPrice(
  exception: CustomerException,
  normalPrice: number,
  isDaily: boolean
): string {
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
  const resolved = resolveCustomerPrice([exception], exception.rental_extra_id, normalPrice);
  return resolved.savings;
}
