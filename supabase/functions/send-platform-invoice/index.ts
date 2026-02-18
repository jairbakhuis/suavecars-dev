import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");

function formatAmount(amount: number, currency: string): string {
  if (currency === "XCG") return `${amount.toFixed(2)} XCG`;
  return `$${amount.toFixed(2)} USD`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { invoice_id } = await req.json();

    if (!invoice_id) {
      return new Response(JSON.stringify({ error: "invoice_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Fetch invoice with tenant info
    const { data: invoice, error: invError } = await supabase
      .from("platform_invoices")
      .select("*, tenants(name, billing_email, billing_currency)")
      .eq("id", invoice_id)
      .single();

    if (invError || !invoice) {
      return new Response(JSON.stringify({ error: "Invoice not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const tenant = (invoice as any).tenants;
    const toEmail = tenant?.billing_email;

    if (!toEmail) {
      return new Response(
        JSON.stringify({ error: "No billing email configured for this tenant" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const currency = invoice.currency || tenant?.billing_currency || "USD";
    const periodStart = new Date(invoice.billing_period_start).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
    const periodEnd = new Date(invoice.billing_period_end).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

    // Build the payment URL (only for USD invoices)
    const appBaseUrl = "https://suavecarssaas.lovable.app";
    const paymentUrl = currency === "USD" ? `${appBaseUrl}/pay-invoice/${invoice_id}` : null;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333; }
    .header { background: #1a1a2e; color: white; padding: 24px; border-radius: 8px 8px 0 0; }
    .header h1 { margin: 0; font-size: 22px; }
    .header p { margin: 4px 0 0; opacity: 0.8; font-size: 13px; }
    .body { padding: 24px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 8px 8px; }
    .invoice-details { background: #f9fafb; border-radius: 6px; padding: 16px; margin: 16px 0; }
    .row { display: flex; justify-content: space-between; padding: 6px 0; font-size: 14px; }
    .row.total { border-top: 1px solid #e5e7eb; margin-top: 8px; padding-top: 12px; font-weight: bold; font-size: 16px; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 20px; font-size: 12px; font-weight: 600; background: #fef3c7; color: #92400e; }
    .pay-btn { display: inline-block; margin: 16px 0; padding: 14px 32px; background: #1a1a2e; color: #ffffff !important; text-decoration: none; border-radius: 8px; font-size: 16px; font-weight: 600; text-align: center; }
    .footer { margin-top: 24px; font-size: 12px; color: #9ca3af; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <h1>SuaveCars Platform Invoice</h1>
    <p>${invoice.invoice_number}</p>
  </div>
  <div class="body">
    <p>Hi ${tenant?.name || "there"},</p>
    <p>Please find your platform usage invoice for the period <strong>${periodStart}</strong> – <strong>${periodEnd}</strong>.</p>

    <div class="invoice-details">
      <div class="row"><span>Invoice Number</span><span>${invoice.invoice_number}</span></div>
      <div class="row"><span>Billing Period</span><span>${periodStart} – ${periodEnd}</span></div>
      <div class="row"><span>Vehicles (Peak Count)</span><span>${invoice.vehicle_count}</span></div>
      <div class="row"><span>Rate per Vehicle</span><span>${formatAmount(invoice.unit_price, currency)}</span></div>
      <div class="row"><span>Subtotal</span><span>${formatAmount(invoice.subtotal, currency)}</span></div>
      <div class="row total"><span>Total Due</span><span>${formatAmount(invoice.total_amount, currency)}</span></div>
    </div>

    <p>Status: <span class="badge">${invoice.payment_status.toUpperCase()}</span></p>

    ${paymentUrl ? `
    <p style="text-align:center;">
      <a href="${paymentUrl}" class="pay-btn">💳 Pay Now via Stripe</a>
    </p>
    <p style="text-align:center; font-size: 13px; color: #6b7280;">Secure payment powered by Stripe</p>
    ` : ""}

    <p>If you have any questions about this invoice, please reply to this email.</p>

    <p>Thank you,<br/>The SuaveCars Team</p>
  </div>
  <div class="footer">
    SuaveCars Platform · noreply@suavecars.com
  </div>
</body>
</html>
    `;

    const emailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: "SuaveCars Platform <noreply@suavecars.com>",
        to: [toEmail],
        subject: `Platform Invoice ${invoice.invoice_number} – ${formatAmount(invoice.total_amount, currency)}`,
        html,
      }),
    });

    if (!emailRes.ok) {
      const errBody = await emailRes.text();
      console.error("Resend error:", errBody);
      return new Response(JSON.stringify({ error: "Failed to send email", details: errBody }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({ success: true, to: toEmail }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("send-platform-invoice error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
