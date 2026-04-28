import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, stripe-signature",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, {
      apiVersion: "2025-08-27.basil",
    });

    const signature = req.headers.get("stripe-signature");
    const webhookSecret = Deno.env.get("STRIPE_CONNECT_WEBHOOK_SECRET");

    if (!signature || !webhookSecret) {
      console.error("Missing stripe-signature header or webhook secret");
      return new Response(JSON.stringify({ error: "Missing signature or secret" }), {
        status: 400, headers: { "Content-Type": "application/json" },
      });
    }

    const body = await req.text();
    let event: Stripe.Event;

    try {
      event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret);
    } catch (err) {
      console.error("Webhook signature verification failed:", err.message);
      return new Response(JSON.stringify({ error: "Invalid signature" }), {
        status: 400, headers: { "Content-Type": "application/json" },
      });
    }

    console.log(`Received event: ${event.type}`);

    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const metadata = session.metadata || {};
      const { reservation_id, invoice_id, tenant_id } = metadata;

      if (!reservation_id) {
        console.warn("No reservation_id in session metadata, skipping");
        return new Response(JSON.stringify({ received: true }), {
          status: 200, headers: { "Content-Type": "application/json" },
        });
      }

      console.log(`Processing payment for reservation: ${reservation_id}, invoice: ${invoice_id}, tenant: ${tenant_id}`);

      const adminClient = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
      );

      // Update invoice if invoice_id provided — idempotent (skip if already paid)
      if (invoice_id) {
        const { data: invoice } = await adminClient
          .from("invoices")
          .select("id, payment_status")
          .eq("id", invoice_id)
          .single();

        if (invoice && invoice.payment_status !== "paid") {
          const amountPaid = session.amount_total ? session.amount_total / 100 : null;

          const { error: invoiceUpdateError } = await adminClient
            .from("invoices")
            .update({
              payment_status: "paid",
              paid_at: new Date().toISOString(),
              amount_paid: amountPaid,
              payment_method: "stripe",
            })
            .eq("id", invoice_id);

          if (invoiceUpdateError) {
            console.error("Failed to update invoice:", invoiceUpdateError);
          } else {
            console.log(`Invoice ${invoice_id} marked as paid`);
          }
        } else if (invoice?.payment_status === "paid") {
          console.log(`Invoice ${invoice_id} already paid, skipping`);
        }
      }

      // Update reservation status to confirmed if still pending
      const { data: reservation } = await adminClient
        .from("reservations")
        .select("id, status")
        .eq("id", reservation_id)
        .single();

      if (reservation && reservation.status === "pending") {
        const { error: resUpdateError } = await adminClient
          .from("reservations")
          .update({ status: "confirmed" })
          .eq("id", reservation_id);

        if (resUpdateError) {
          console.error("Failed to update reservation status:", resUpdateError);
        } else {
          console.log(`Reservation ${reservation_id} confirmed`);
        }
      }
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200, headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Webhook error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500, headers: { "Content-Type": "application/json" },
    });
  }
});
