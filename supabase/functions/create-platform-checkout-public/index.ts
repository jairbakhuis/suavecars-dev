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

  try {
    const { invoice_id } = await req.json();
    if (!invoice_id) {
      return new Response(JSON.stringify({ error: "invoice_id is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Use service role to fetch invoice (public link — no user auth required)
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: invoice, error: invoiceError } = await supabase
      .from("platform_invoices")
      .select("*, tenants(name, slug)")
      .eq("id", invoice_id)
      .single();

    if (invoiceError || !invoice) {
      return new Response(JSON.stringify({ error: "Invoice not found" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (invoice.payment_status === "paid") {
      return new Response(JSON.stringify({ error: "Invoice is already paid" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const currency = invoice.currency || "USD";
    if (currency !== "USD") {
      return new Response(JSON.stringify({ error: "Stripe payments are only available for USD invoices." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2025-08-27.basil",
    });

    // Check Stripe for any already-completed session for this invoice to prevent double charging
    const existingSessions = await stripe.checkout.sessions.list({ limit: 5 });
    const alreadyPaid = existingSessions.data.find(
      (s) => s.metadata?.invoice_id === invoice_id && s.payment_status === "paid"
    );
    if (alreadyPaid) {
      // Auto-reconcile: mark invoice as paid in DB
      await supabase.from("platform_invoices").update({
        payment_status: "paid",
        paid_at: new Date().toISOString(),
      }).eq("id", invoice_id);
      return new Response(JSON.stringify({ error: "This invoice has already been paid." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const tenantName = (invoice as any).tenants?.name || "Tenant";
    const stripeAmount = Math.round(invoice.total_amount * 100);

    const origin = req.headers.get("origin") || "https://suavecarssaas.lovable.app";

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "usd",
            unit_amount: stripeAmount,
            product_data: {
              name: `SuaveCars Platform Invoice – ${tenantName}`,
              description: `Invoice #${invoice.invoice_number} | Billing period: ${invoice.billing_period_start} – ${invoice.billing_period_end} | ${invoice.vehicle_count} vehicle(s) × $${invoice.unit_price} USD`,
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
    console.error("create-platform-checkout-public error:", message);
    return new Response(JSON.stringify({ error: message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
