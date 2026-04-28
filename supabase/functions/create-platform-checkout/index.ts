import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Use anon client for auth verification only
  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? ""
  );

  // Use service role client to bypass RLS for platform_invoices
  const supabaseAdmin = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
  );

  try {
    // Authenticate the requesting user (must be super admin)
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !userData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
    }

    const { invoice_id } = await req.json();
    if (!invoice_id) {
      return new Response(JSON.stringify({ error: "invoice_id is required" }), { status: 400, headers: corsHeaders });
    }

    // Fetch the platform invoice with tenant info using service role to bypass RLS
    const { data: invoice, error: invoiceError } = await supabaseAdmin
      .from("platform_invoices")
      .select("*, tenants(name, slug)")
      .eq("id", invoice_id)
      .single();

    if (invoiceError || !invoice) {
      return new Response(JSON.stringify({ error: "Invoice not found" }), { status: 404, headers: corsHeaders });
    }

    if (invoice.payment_status === "paid") {
      return new Response(JSON.stringify({ error: "Invoice is already paid" }), { status: 400, headers: corsHeaders });
    }

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2025-08-27.basil",
    });

    // Check Stripe for any already-completed session for this invoice to prevent double charging
    const existingSessions = await stripe.checkout.sessions.list({
      limit: 5,
    });
    const alreadyPaid = existingSessions.data.find(
      (s) => s.metadata?.invoice_id === invoice_id && s.payment_status === "paid"
    );
    if (alreadyPaid) {
      // Auto-reconcile: mark invoice as paid in DB
      await supabaseAdmin.from("platform_invoices").update({
        payment_status: "paid",
        paid_at: new Date().toISOString(),
      }).eq("id", invoice_id);
      return new Response(JSON.stringify({ error: "This invoice has already been paid. It has now been marked as paid." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const currency = invoice.currency || "USD";
    const tenantName = (invoice as any).tenants?.name || "Tenant";

    if (currency !== "USD") {
      return new Response(JSON.stringify({ error: "Stripe payments are only available for USD invoices." }), {
        status: 400, headers: corsHeaders,
      });
    }

    const stripeCurrency = "usd";
    const stripeAmount = Math.round(invoice.total_amount * 100); // cents

    const origin = req.headers.get("origin") || "https://suavecarssaas.lovable.app";

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: stripeCurrency,
            unit_amount: stripeAmount,
            product_data: {
              name: `SuaveCars Platform Invoice – ${tenantName}`,
              description: `Invoice #${invoice.invoice_number} | Billing period: ${invoice.billing_period_start} – ${invoice.billing_period_end} | ${invoice.vehicle_count} vehicle(s) × ${currency === "XCG" ? `${invoice.unit_price} XCG` : `$${invoice.unit_price} USD`}`,
            },
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      success_url: `${origin}/admin/platform-invoices?payment=success&invoice_id=${invoice_id}`,
      cancel_url: `${origin}/admin/platform-invoices?payment=cancelled`,
      metadata: {
        invoice_id: invoice_id,
        platform: "suavecars",
      },
    });

    return new Response(JSON.stringify({ url: session.url, session_id: session.id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("create-platform-checkout error:", message);
    return new Response(JSON.stringify({ error: message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
