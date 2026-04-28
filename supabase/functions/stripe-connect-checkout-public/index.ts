import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { tenantId, reservationId, invoiceId, amount, customerEmail, successUrl, cancelUrl } = body;

    if (!tenantId || !reservationId || !amount) {
      return new Response(JSON.stringify({ error: "tenantId, reservationId, and amount are required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Validate reservation exists and belongs to tenant
    const { data: reservation, error: resError } = await adminClient
      .from("reservations")
      .select("id, reservation_number, tenant_id, total_amount, status")
      .eq("id", reservationId)
      .eq("tenant_id", tenantId)
      .single();

    if (resError || !reservation) {
      return new Response(JSON.stringify({ error: "Reservation not found or does not belong to this tenant" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get tenant's Stripe account
    const { data: tenant, error: tenantError } = await adminClient
      .from("tenants")
      .select("stripe_account_id, stripe_onboarding_complete, name, billing_currency")
      .eq("id", tenantId)
      .single();

    if (tenantError || !tenant?.stripe_account_id || !tenant.stripe_onboarding_complete) {
      return new Response(JSON.stringify({ error: "Stripe not configured for this tenant" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, {
      apiVersion: "2025-08-27.basil",
    });

    const amountInCents = Math.round(amount * 100);
    const currency = (tenant.billing_currency || "USD").toLowerCase();

    const lineItemName = `${tenant.name} - Rental Payment (${reservation.reservation_number})`;

    const sessionParams: Stripe.Checkout.SessionCreateParams = {
      line_items: [
        {
          price_data: {
            currency,
            product_data: { name: lineItemName },
            unit_amount: amountInCents,
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      success_url: successUrl || `https://saas.suavecars.com/confirmation/${reservationId}?payment=success`,
      cancel_url: cancelUrl || `https://saas.suavecars.com`,
      metadata: {
        tenant_id: tenantId,
        reservation_id: reservationId,
        invoice_id: invoiceId || "",
        payment_type: "rental",
      },
    };

    if (customerEmail) {
      sessionParams.customer_email = customerEmail;
    }

    const session = await stripe.checkout.sessions.create(sessionParams, {
      stripeAccount: tenant.stripe_account_id,
    });

    return new Response(
      JSON.stringify({ url: session.url, sessionId: session.id }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Stripe Connect public checkout error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
