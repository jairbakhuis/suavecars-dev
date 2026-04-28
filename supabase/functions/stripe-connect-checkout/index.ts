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
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: req.headers.get("Authorization")! } } }
    );

    const token = req.headers.get("Authorization")?.replace("Bearer ", "");
    if (!token) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: claimsData, error: claimsError } = await supabaseClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { tenantId, reservationId, amount, description, type, customerEmail, successUrl, cancelUrl } = body;

    if (!tenantId || !reservationId || !amount) {
      return new Response(JSON.stringify({ error: "tenantId, reservationId, and amount required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Extract user ID from claims
    const userId = claimsData.claims.sub as string;

    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // 1. Verify caller belongs to the tenant (check tenant_users + super_admin bypass)
    const isSuperAdmin = await adminClient.rpc("is_super_admin", { _user_id: userId });
    if (!isSuperAdmin.data) {
      const { data: membership, error: membershipError } = await adminClient
        .from("tenant_users")
        .select("id")
        .eq("user_id", userId)
        .eq("tenant_id", tenantId)
        .eq("is_active", true)
        .maybeSingle();

      if (membershipError || !membership) {
        // Fallback: check legacy tenant_memberships
        const { data: legacyMembership } = await adminClient
          .from("tenant_memberships")
          .select("id")
          .eq("user_id", userId)
          .eq("tenant_id", tenantId)
          .maybeSingle();

        if (!legacyMembership) {
          return new Response(JSON.stringify({ error: "Forbidden" }), {
            status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }

    // 2. Verify reservation belongs to the tenant
    const { data: reservationCheck, error: resError } = await adminClient
      .from("reservations")
      .select("id, tenant_id")
      .eq("id", reservationId)
      .single();

    if (resError || !reservationCheck || reservationCheck.tenant_id !== tenantId) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 3. Verify amount matches actual invoice
    const { data: invoice, error: invError } = await adminClient
      .from("invoices")
      .select("total_amount, amount_paid")
      .eq("reservation_id", reservationId)
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (invError || !invoice) {
      return new Response(JSON.stringify({ error: "Invoice not found" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const remainingBalance = invoice.total_amount - (invoice.amount_paid || 0);
    if (Math.abs(amount - remainingBalance) > 0.01 && Math.abs(amount - invoice.total_amount) > 0.01) {
      return new Response(JSON.stringify({ error: "Amount mismatch" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get tenant's Stripe account
    const { data: tenant } = await adminClient
      .from("tenants")
      .select("stripe_account_id, stripe_onboarding_complete, name, billing_currency")
      .eq("id", tenantId)
      .single();

    if (!tenant?.stripe_account_id || !tenant.stripe_onboarding_complete) {
      return new Response(JSON.stringify({ error: "Stripe not configured for this tenant" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get reservation details
    const { data: reservation } = await adminClient
      .from("reservations")
      .select("reservation_number, client_id")
      .eq("id", reservationId)
      .single();

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, {
      apiVersion: "2025-08-27.basil",
    });

    // Convert amount to cents
    const amountInCents = Math.round(amount * 100);
    const currency = (tenant.billing_currency || "USD").toLowerCase();

    const origin = req.headers.get("origin") || "https://suavecarssaas.lovable.app";
    const paymentType = type || "rental";
    const lineItemName = description || `${tenant.name} - ${paymentType === "deposit" ? "Security Deposit" : paymentType === "damages" ? "Damage Charges" : "Rental Payment"} (${reservation?.reservation_number || reservationId})`;

    // Create Stripe Checkout session on behalf of tenant's connected account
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
      success_url: successUrl || `${origin}/settings?tab=payments&payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: cancelUrl || `${origin}/settings?tab=payments&payment=cancelled`,
      metadata: {
        tenant_id: tenantId,
        reservation_id: reservationId,
        payment_type: paymentType,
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
    console.error("Stripe Connect checkout error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
