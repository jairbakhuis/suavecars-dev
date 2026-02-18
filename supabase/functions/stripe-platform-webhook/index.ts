import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, stripe-signature",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const webhookSecret = Deno.env.get("STRIPE_PLATFORM_WEBHOOK_SECRET");
  if (!webhookSecret) {
    console.error("STRIPE_PLATFORM_WEBHOOK_SECRET is not set");
    return new Response(JSON.stringify({ error: "Webhook secret not configured" }), {
      status: 500, headers: { "Content-Type": "application/json" },
    });
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return new Response(JSON.stringify({ error: "No stripe-signature header" }), {
      status: 400, headers: { "Content-Type": "application/json" },
    });
  }

  const body = await req.text();

  let event: Stripe.Event;
  try {
    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2025-08-27.basil",
    });
    event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret);
  } catch (err) {
    console.error("Webhook signature verification failed:", err);
    return new Response(JSON.stringify({ error: "Invalid signature" }), {
      status: 400, headers: { "Content-Type": "application/json" },
    });
  }

  // Only handle completed checkout sessions
  if (event.type !== "checkout.session.completed") {
    return new Response(JSON.stringify({ received: true }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  const session = event.data.object as Stripe.Checkout.Session;

  // Only handle platform invoices (identified by metadata)
  const invoiceId = session.metadata?.invoice_id;
  const platform = session.metadata?.platform;

  if (platform !== "suavecars" || !invoiceId) {
    console.log("Not a SuaveCars platform invoice, skipping.");
    return new Response(JSON.stringify({ received: true }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  if (session.payment_status !== "paid") {
    console.log("Session not paid yet, skipping.");
    return new Response(JSON.stringify({ received: true }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  // Use service role to update invoice — no user auth needed for webhooks
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const { error } = await supabase
    .from("platform_invoices")
    .update({
      payment_status: "paid",
      paid_at: new Date().toISOString(),
    })
    .eq("id", invoiceId)
    .neq("payment_status", "paid"); // idempotent — don't overwrite if already paid

  if (error) {
    console.error("Failed to update invoice:", error);
    return new Response(JSON.stringify({ error: "Failed to update invoice" }), {
      status: 500, headers: { "Content-Type": "application/json" },
    });
  }

  console.log(`Invoice ${invoiceId} marked as paid via Stripe webhook.`);
  return new Response(JSON.stringify({ received: true, invoice_id: invoiceId }), {
    headers: { "Content-Type": "application/json" },
  });
});
