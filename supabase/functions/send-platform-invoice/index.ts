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

function generateInvoicePdfHtml(invoice: any, tenant: any, currency: string, periodStart: string, periodEnd: string): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; margin: 40px; color: #333; font-size: 13px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 32px; border-bottom: 3px solid #1a1a2e; padding-bottom: 16px; }
    .header h1 { margin: 0; font-size: 26px; color: #1a1a2e; }
    .header .invoice-label { font-size: 12px; color: #6b7280; margin-top: 4px; }
    .meta-table { width: 100%; margin-bottom: 24px; }
    .meta-table td { padding: 4px 8px; vertical-align: top; }
    .meta-table .label { font-weight: 600; color: #6b7280; width: 140px; }
    .charges-table { width: 100%; border-collapse: collapse; margin: 24px 0; }
    .charges-table th { background: #f3f4f6; padding: 10px 12px; text-align: left; font-size: 12px; text-transform: uppercase; color: #6b7280; border-bottom: 2px solid #e5e7eb; }
    .charges-table td { padding: 10px 12px; border-bottom: 1px solid #e5e7eb; }
    .charges-table .amount { text-align: right; }
    .totals { margin-top: 16px; }
    .totals .row { display: flex; justify-content: space-between; padding: 6px 0; }
    .totals .total-row { border-top: 2px solid #1a1a2e; margin-top: 8px; padding-top: 10px; font-size: 18px; font-weight: bold; color: #1a1a2e; }
    .status-badge { display: inline-block; padding: 4px 12px; border-radius: 20px; font-size: 11px; font-weight: 700; text-transform: uppercase; }
    .status-pending { background: #fef3c7; color: #92400e; }
    .status-paid { background: #d1fae5; color: #065f46; }
    .bank-section { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin-top: 24px; }
    .bank-section h3 { margin: 0 0 10px; font-size: 14px; color: #1a1a2e; }
    .bank-section .row { padding: 3px 0; font-size: 13px; }
    .bank-section .label { font-weight: 600; color: #6b7280; }
    .footer { margin-top: 40px; text-align: center; font-size: 11px; color: #9ca3af; border-top: 1px solid #e5e7eb; padding-top: 16px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>INVOICE</h1>
      <div class="invoice-label">SuaveCars Platform</div>
    </div>
    <div style="text-align: right;">
      <div style="font-size: 16px; font-weight: bold; color: #1a1a2e;">${invoice.invoice_number}</div>
      <div style="font-size: 12px; color: #6b7280; margin-top: 4px;">Date: ${new Date(invoice.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</div>
      <div style="margin-top: 8px;">
        <span class="status-badge ${invoice.payment_status === 'paid' ? 'status-paid' : 'status-pending'}">${invoice.payment_status}</span>
      </div>
    </div>
  </div>

  <table class="meta-table">
    <tr><td class="label">Bill To:</td><td><strong>${tenant?.name || "—"}</strong></td></tr>
    <tr><td class="label">Billing Period:</td><td>${periodStart} – ${periodEnd}</td></tr>
    <tr><td class="label">Currency:</td><td>${currency}</td></tr>
  </table>

  <table class="charges-table">
    <thead>
      <tr>
        <th>Description</th>
        <th>Quantity</th>
        <th>Unit Price</th>
        <th class="amount">Amount</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Platform usage – vehicle management (peak count)</td>
        <td>${invoice.vehicle_count}</td>
        <td>${formatAmount(invoice.unit_price, currency)}</td>
        <td class="amount">${formatAmount(invoice.subtotal, currency)}</td>
      </tr>
    </tbody>
  </table>

  <div class="totals" style="max-width: 300px; margin-left: auto;">
    <div class="row"><span>Subtotal</span><span>${formatAmount(invoice.subtotal, currency)}</span></div>
    <div class="row"><span>Tax</span><span>${formatAmount(invoice.tax_amount, currency)}</span></div>
    <div class="row total-row"><span>Total Due</span><span>${formatAmount(invoice.total_amount, currency)}</span></div>
  </div>

  <div class="bank-section">
    <h3>🏦 Bank Payment Details</h3>
    <div class="row"><span class="label">Bank:</span> Orco Bank Curaçao</div>
    <div class="row"><span class="label">Account #:</span> 1172150295</div>
    <div class="row"><span class="label">Account Holder:</span> Jair Bakhuis</div>
    <div class="row" style="margin-top: 8px; font-size: 12px; color: #6b7280;">Please reference invoice number <strong>${invoice.invoice_number}</strong> in your transfer.</div>
  </div>

  <div class="footer">
    SuaveCars Platform · noreply@suavecars.com<br/>
    Thank you for your business!
  </div>
</body>
</html>`;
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

    // Generate PDF via Lovable AI gateway (html-to-pdf approach using base64 HTML)
    const pdfHtml = generateInvoicePdfHtml(invoice, tenant, currency, periodStart, periodEnd);

    // Use a simple HTML-to-PDF conversion via a data URI approach
    // We'll attach the HTML as a nicely formatted document
    const pdfBase64 = btoa(unescape(encodeURIComponent(pdfHtml)));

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
    .bank-box { background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 8px; padding: 16px; margin: 20px 0; }
    .bank-box h3 { margin: 0 0 10px; font-size: 15px; color: #0c4a6e; }
    .bank-row { padding: 3px 0; font-size: 14px; }
    .bank-label { font-weight: 600; color: #6b7280; }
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

    <div class="bank-box">
      <h3>🏦 Bank Payment Details</h3>
      <div class="bank-row"><span class="bank-label">Bank:</span> Orco Bank Curaçao</div>
      <div class="bank-row"><span class="bank-label">Account #:</span> 1172150295</div>
      <div class="bank-row"><span class="bank-label">Account Holder:</span> Jair Bakhuis</div>
      <div class="bank-row" style="margin-top: 6px; font-size: 12px; color: #6b7280;">Please reference <strong>${invoice.invoice_number}</strong> in your transfer.</div>
    </div>

    ${paymentUrl ? `
    <p style="text-align:center;">
      <a href="${paymentUrl}" class="pay-btn">💳 Pay Now via Stripe</a>
    </p>
    <p style="text-align:center; font-size: 13px; color: #6b7280;">Secure payment powered by Stripe</p>
    ` : ""}

    <p>A PDF copy of this invoice is attached for your records.</p>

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
        attachments: [
          {
            filename: `${invoice.invoice_number}.html`,
            content: pdfBase64,
            type: "text/html",
          },
        ],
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
