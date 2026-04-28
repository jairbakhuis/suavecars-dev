import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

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
  const platform = session.metadata?.platform;

  if (platform !== "suavecars") {
    console.log("Not a SuaveCars session, skipping.");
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

  // Use service role — no user auth needed for webhooks
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const sessionType = session.metadata?.type;

  // Handle trial activation payments
  if (sessionType === "trial_activation") {
    const tenantId = session.metadata?.tenant_id;
    if (!tenantId) {
      console.error("trial_activation session missing tenant_id");
      return new Response(JSON.stringify({ received: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    const { error: activateError } = await supabase
      .from("tenants")
      .update({ subscription_status: "active" })
      .eq("id", tenantId);

    if (activateError) {
      console.error("Failed to activate tenant:", activateError);
      return new Response(JSON.stringify({ error: "Failed to activate tenant" }), {
        status: 500, headers: { "Content-Type": "application/json" },
      });
    }

    // Also mark any pending platform invoices for this tenant as paid
    const { error: invoiceError } = await supabase
      .from("platform_invoices")
      .update({
        payment_status: "paid",
        paid_at: new Date().toISOString(),
      })
      .eq("tenant_id", tenantId)
      .eq("payment_status", "pending");

    if (invoiceError) {
      console.error("Failed to update pending invoices for tenant:", invoiceError);
    } else {
      console.log(`Marked pending platform invoices as paid for tenant ${tenantId}`);
    }

    // Send notification email
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    if (resendApiKey) {
      const { data: tenant } = await supabase
        .from("tenants")
        .select("name, slug")
        .eq("id", tenantId)
        .single();

      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "SuaveCars Platform <noreply@suavecars.com>",
          to: ["jair.bakhuis@gmail.com"],
          subject: `[SuaveCars] Tenant activated via Stripe — ${tenant?.name || tenantId}`,
          text: `Tenant "${tenant?.name}" (slug: ${tenant?.slug}) has been automatically activated after successful Stripe payment.\n\nTenant ID: ${tenantId}\nAmount: ${(session.amount_total || 0) / 100} ${session.currency?.toUpperCase()}`,
        }),
      });
    }

    console.log(`Tenant ${tenantId} activated via Stripe payment.`);
    return new Response(JSON.stringify({ received: true, activated: tenantId }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  // Handle platform invoice payments (existing logic)
  const invoiceId = session.metadata?.invoice_id;
  if (!invoiceId) {
    console.log("No invoice_id in metadata, skipping.");
    return new Response(JSON.stringify({ received: true }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  const { error } = await supabase
    .from("platform_invoices")
    .update({
      payment_status: "paid",
      paid_at: new Date().toISOString(),
    })
    .eq("id", invoiceId)
    .neq("payment_status", "paid");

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
