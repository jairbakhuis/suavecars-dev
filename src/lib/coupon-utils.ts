/**
 * Coupon validation and calculation logic.
 * Single source of truth — used by admin wizard, admin checkout, and edge function.
 */

export interface CouponRecord {
  id: string;
  code: string;
  discount_type: "percentage" | "fixed" | "conditional" | "free_day";
  discount_value: number;
  max_discount_cap: number | null;
  condition_threshold: number | null;
  condition_discount_type: "percentage" | "fixed" | null;
  condition_discount_value: number | null;
  usage_limit_type: "single" | "limited" | "unlimited";
  usage_limit: number | null;
  usage_count: number;
  valid_from: string | null;
  valid_until: string | null;
  min_rental_days: number | null;
  min_order_value: number | null;
  is_active: boolean;
  free_day_mode: "one_time" | "recurring" | null;
  free_day_minimum_days: number | null;
  rental_period_start: string | null;
  rental_period_end: string | null;
}

export interface OrderDetails {
  subtotal: number;
  rental_days: number;
  daily_rate?: number;
  rental_start_date?: string;
  rental_end_date?: string;
}

export interface CouponValidationResult {
  valid: boolean;
  coupon_id?: string;
  coupon_code?: string;
  discount_amount?: number;
  discount_label?: string;
  final_total?: number;
  free_days_applied?: number;
  message: string;
}

export function validateCoupon(
  coupon: CouponRecord | null,
  orderDetails: OrderDetails
): CouponValidationResult {
  // 1. Not found
  if (!coupon) {
    return { valid: false, message: "Invalid coupon code." };
  }

  // 2. Active check
  if (!coupon.is_active) {
    return { valid: false, message: "This coupon is no longer active." };
  }

  const today = new Date().toISOString().split("T")[0];

  // 3. Valid from
  if (coupon.valid_from && today < coupon.valid_from) {
    return { valid: false, message: "This coupon is not valid yet." };
  }

  // 4. Valid until
  if (coupon.valid_until && today > coupon.valid_until) {
    return { valid: false, message: "This coupon has expired." };
  }

  // 5. Usage limits
  if (coupon.usage_limit_type === "single" && coupon.usage_count >= 1) {
    return { valid: false, message: "This coupon has already been used." };
  }
  if (
    coupon.usage_limit_type === "limited" &&
    coupon.usage_limit !== null &&
    coupon.usage_count >= coupon.usage_limit
  ) {
    return { valid: false, message: "This coupon has reached its usage limit." };
  }

  // 6. Min order value
  if (coupon.min_order_value !== null && orderDetails.subtotal < coupon.min_order_value) {
    return {
      valid: false,
      message: `A minimum order of $${coupon.min_order_value.toFixed(2)} is required for this coupon.`,
    };
  }

  // 7. Min rental days
  if (coupon.min_rental_days !== null && orderDetails.rental_days < coupon.min_rental_days) {
    return {
      valid: false,
      message: `This coupon requires a minimum rental of ${coupon.min_rental_days} days.`,
    };
  }

  // 8. Rental period check
  if (coupon.rental_period_start || coupon.rental_period_end) {
    const rentalStart = orderDetails.rental_start_date;
    const rentalEnd = orderDetails.rental_end_date;
    if (rentalStart && coupon.rental_period_start && rentalStart < coupon.rental_period_start) {
      return {
        valid: false,
        message: `This coupon is only valid for rentals starting from ${coupon.rental_period_start}.`,
      };
    }
    if (rentalEnd && coupon.rental_period_end && rentalEnd > coupon.rental_period_end) {
      return {
        valid: false,
        message: `This coupon is only valid for rentals ending by ${coupon.rental_period_end}.`,
      };
    }
  }

  // 9. Conditional threshold
  if (coupon.discount_type === "conditional") {
    if (
      coupon.condition_threshold !== null &&
      orderDetails.subtotal < coupon.condition_threshold
    ) {
      return {
        valid: false,
        message: `This coupon applies to orders over $${coupon.condition_threshold.toFixed(2)}. Your current subtotal is $${orderDetails.subtotal.toFixed(2)}.`,
      };
    }
  }

  // 9. Calculate discount
  let discountAmount = 0;
  let discountLabel = "";
  let freeDaysApplied = 0;

  if (coupon.discount_type === "percentage") {
    discountAmount = orderDetails.subtotal * (coupon.discount_value / 100);
    if (coupon.max_discount_cap !== null) {
      discountAmount = Math.min(discountAmount, coupon.max_discount_cap);
    }
    discountLabel = `${coupon.discount_value}% off`;
    if (coupon.max_discount_cap !== null) {
      discountLabel += ` (max $${coupon.max_discount_cap.toFixed(2)})`;
    }
  } else if (coupon.discount_type === "fixed") {
    discountAmount = coupon.discount_value;
    discountLabel = `$${coupon.discount_value.toFixed(2)} off`;
  } else if (coupon.discount_type === "conditional") {
    if (coupon.condition_discount_type === "percentage" && coupon.condition_discount_value !== null) {
      discountAmount = orderDetails.subtotal * (coupon.condition_discount_value / 100);
      if (coupon.max_discount_cap !== null) {
        discountAmount = Math.min(discountAmount, coupon.max_discount_cap);
      }
      discountLabel = `${coupon.condition_discount_value}% off orders over $${coupon.condition_threshold?.toFixed(2)}`;
    } else if (coupon.condition_discount_type === "fixed" && coupon.condition_discount_value !== null) {
      discountAmount = coupon.condition_discount_value;
      discountLabel = `$${coupon.condition_discount_value.toFixed(2)} off orders over $${coupon.condition_threshold?.toFixed(2)}`;
    }
  } else if (coupon.discount_type === "free_day") {
    const minDays = coupon.free_day_minimum_days || 3;
    const dailyRate = orderDetails.daily_rate || 0;
    const totalDays = orderDetails.rental_days;

    if (totalDays < minDays) {
      return {
        valid: false,
        message: `This coupon requires a minimum of ${minDays} days.`,
      };
    }

    if (coupon.free_day_mode === "recurring") {
      freeDaysApplied = Math.floor(totalDays / minDays);
      discountAmount = freeDaysApplied * dailyRate;
      discountLabel = `${freeDaysApplied} free day${freeDaysApplied !== 1 ? "s" : ""} applied`;
    } else {
      // one_time (default)
      freeDaysApplied = 1;
      discountAmount = dailyRate;
      discountLabel = "1 free day applied";
    }
  }

  // 10. Safety cap
  discountAmount = Math.min(discountAmount, orderDetails.subtotal);
  discountAmount = Math.round(discountAmount * 100) / 100;

  const finalTotal = Math.max(0, orderDetails.subtotal - discountAmount);

  return {
    valid: true,
    coupon_id: coupon.id,
    coupon_code: coupon.code,
    discount_amount: discountAmount,
    discount_label: discountLabel,
    final_total: finalTotal,
    free_days_applied: freeDaysApplied > 0 ? freeDaysApplied : undefined,
    message: "Coupon applied!",
  };
}

/**
 * Format a human-readable discount summary for display in tables.
 */
export function formatCouponDiscount(coupon: {
  discount_type: string;
  discount_value: number;
  max_discount_cap?: number | null;
  condition_threshold?: number | null;
  condition_discount_type?: string | null;
  condition_discount_value?: number | null;
  free_day_mode?: string | null;
  free_day_minimum_days?: number | null;
}): string {
  if (coupon.discount_type === "percentage") {
    let label = `${coupon.discount_value}% off`;
    if (coupon.max_discount_cap) label += ` (max $${coupon.max_discount_cap})`;
    return label;
  }
  if (coupon.discount_type === "fixed") {
    return `$${coupon.discount_value} off`;
  }
  if (coupon.discount_type === "conditional") {
    const val = coupon.condition_discount_value ?? 0;
    const type = coupon.condition_discount_type === "percentage" ? `${val}%` : `$${val}`;
    return `${type} off orders over $${coupon.condition_threshold ?? 0}`;
  }
  if (coupon.discount_type === "free_day") {
    const minDays = coupon.free_day_minimum_days || 3;
    if (coupon.free_day_mode === "recurring") {
      return `1 free day per ${minDays} days booked`;
    }
    return `1 free day (min. ${minDays} days)`;
  }
  return "";
}

export function generateCouponCode(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}
