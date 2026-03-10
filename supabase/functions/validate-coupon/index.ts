import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Simple in-memory rate limiter (reset on cold start, good enough for edge)
const rateLimits = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = rateLimits.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimits.set(key, { count: 1, resetAt: now + 10 * 60 * 1000 }); // 10 min window
    return false;
  }
  entry.count++;
  if (entry.count > 10) return true;
  return false;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    // Handle increment action (called on booking confirmation)
    if (body.action === "increment" && body.coupon_id) {
      const { data: coupon, error: fetchErr } = await supabase
        .from("coupons")
        .select("id, usage_count, usage_limit_type, usage_limit")
        .eq("id", body.coupon_id)
        .maybeSingle();

      if (fetchErr || !coupon) {
        return new Response(
          JSON.stringify({ success: false, message: "Coupon not found." }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const newCount = (coupon.usage_count || 0) + 1;
      const updates: Record<string, unknown> = { usage_count: newCount };

      // Auto-deactivate if limits reached
      if (coupon.usage_limit_type === "single" && newCount >= 1) {
        updates.is_active = false;
      } else if (
        coupon.usage_limit_type === "limited" &&
        coupon.usage_limit !== null &&
        newCount >= coupon.usage_limit
      ) {
        updates.is_active = false;
      }

      const { error: updateErr } = await supabase
        .from("coupons")
        .update(updates)
        .eq("id", body.coupon_id);

      if (updateErr) {
        console.error("Coupon increment error:", updateErr);
        return new Response(
          JSON.stringify({ success: false, message: "Failed to update coupon usage." }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 }
        );
      }

      return new Response(
        JSON.stringify({ success: true, new_count: newCount }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Validate action (default)
    const { code, tenant_id, subtotal, rental_days, daily_rate, rental_start_date, rental_end_date } = body;

    if (!code || !tenant_id) {
      return new Response(
        JSON.stringify({ valid: false, message: "Missing required fields." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
      );
    }

    // Rate limit by tenant + forwarded IP
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const rateLimitKey = `${tenant_id}:${ip}`;
    if (isRateLimited(rateLimitKey)) {
      return new Response(
        JSON.stringify({ valid: false, message: "Too many attempts. Please try again later." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 429 }
      );
    }

    // Look up coupon
    const { data: coupon, error } = await supabase
      .from("coupons")
      .select("*")
      .eq("tenant_id", tenant_id)
      .eq("code", code.toUpperCase())
      .maybeSingle();

    if (error) {
      console.error("Coupon lookup error:", error);
      return new Response(
        JSON.stringify({ valid: false, message: "Invalid coupon code." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!coupon) {
      return new Response(
        JSON.stringify({ valid: false, message: "Invalid coupon code." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Validate
    if (!coupon.is_active) {
      return new Response(
        JSON.stringify({ valid: false, message: "This coupon is no longer valid." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const today = new Date().toISOString().split("T")[0];

    if (coupon.valid_from && today < coupon.valid_from) {
      return new Response(
        JSON.stringify({ valid: false, message: "This coupon is not valid yet." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (coupon.valid_until && today > coupon.valid_until) {
      return new Response(
        JSON.stringify({ valid: false, message: "This coupon has expired." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (coupon.usage_limit_type === "single" && coupon.usage_count >= 1) {
      return new Response(
        JSON.stringify({ valid: false, message: "This coupon has already been used." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (
      coupon.usage_limit_type === "limited" &&
      coupon.usage_limit !== null &&
      coupon.usage_count >= coupon.usage_limit
    ) {
      return new Response(
        JSON.stringify({ valid: false, message: "This coupon has reached its usage limit." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const orderSubtotal = subtotal || 0;
    const days = rental_days || 0;
    const dayRate = daily_rate || 0;

    if (coupon.min_order_value !== null && orderSubtotal < coupon.min_order_value) {
      return new Response(
        JSON.stringify({
          valid: false,
          message: `A minimum order of $${coupon.min_order_value} is required for this coupon.`,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (coupon.min_rental_days !== null && days < coupon.min_rental_days) {
      return new Response(
        JSON.stringify({
          valid: false,
          message: `This coupon requires a minimum rental of ${coupon.min_rental_days} days.`,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Rental period check
    if (coupon.rental_period_start || coupon.rental_period_end) {
      if (rental_start_date && coupon.rental_period_start && rental_start_date < coupon.rental_period_start) {
        return new Response(
          JSON.stringify({
            valid: false,
            message: `This coupon is only valid for rentals starting from ${coupon.rental_period_start}.`,
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (rental_end_date && coupon.rental_period_end && rental_end_date > coupon.rental_period_end) {
        return new Response(
          JSON.stringify({
            valid: false,
            message: `This coupon is only valid for rentals ending by ${coupon.rental_period_end}.`,
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    if (
      coupon.discount_type === "conditional" &&
      coupon.condition_threshold !== null &&
      orderSubtotal < coupon.condition_threshold
    ) {
      return new Response(
        JSON.stringify({
          valid: false,
          message: `This coupon applies to orders over $${coupon.condition_threshold}. Your current subtotal is $${orderSubtotal.toFixed(2)}.`,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Calculate discount
    let discountAmount = 0;
    let discountLabel = "";
    let freeDaysApplied = 0;

    if (coupon.discount_type === "percentage") {
      discountAmount = orderSubtotal * (coupon.discount_value / 100);
      if (coupon.max_discount_cap !== null) {
        discountAmount = Math.min(discountAmount, coupon.max_discount_cap);
      }
      discountLabel = `${coupon.discount_value}% off`;
    } else if (coupon.discount_type === "fixed") {
      discountAmount = coupon.discount_value;
      discountLabel = `$${coupon.discount_value} off`;
    } else if (coupon.discount_type === "conditional") {
      if (coupon.condition_discount_type === "percentage") {
        discountAmount = orderSubtotal * (coupon.condition_discount_value / 100);
        if (coupon.max_discount_cap !== null) {
          discountAmount = Math.min(discountAmount, coupon.max_discount_cap);
        }
        discountLabel = `${coupon.condition_discount_value}% off`;
      } else {
        discountAmount = coupon.condition_discount_value;
        discountLabel = `$${coupon.condition_discount_value} off`;
      }
    } else if (coupon.discount_type === "free_day") {
      const minDays = coupon.free_day_minimum_days || 3;

      if (days < minDays) {
        return new Response(
          JSON.stringify({
            valid: false,
            message: `This coupon requires a minimum of ${minDays} days.`,
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (coupon.free_day_mode === "recurring") {
        freeDaysApplied = Math.floor(days / minDays);
        discountAmount = freeDaysApplied * dayRate;
        discountLabel = `${freeDaysApplied} free day${freeDaysApplied !== 1 ? "s" : ""} applied`;
      } else {
        freeDaysApplied = 1;
        discountAmount = dayRate;
        discountLabel = "1 free day applied";
      }
    }

    discountAmount = Math.min(discountAmount, orderSubtotal);
    discountAmount = Math.round(discountAmount * 100) / 100;

    return new Response(
      JSON.stringify({
        valid: true,
        coupon_id: coupon.id,
        coupon_code: coupon.code,
        discount_amount: discountAmount,
        discount_label: discountLabel,
        final_total: Math.max(0, orderSubtotal - discountAmount),
        free_days_applied: freeDaysApplied > 0 ? freeDaysApplied : undefined,
        message: "Coupon applied!",
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("validate-coupon error:", err);
    return new Response(
      JSON.stringify({ valid: false, message: "An error occurred. Please try again." }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 }
    );
  }
});
