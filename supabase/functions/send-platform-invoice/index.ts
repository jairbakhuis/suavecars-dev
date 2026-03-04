import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { jsPDF } from "https://esm.sh/jspdf@2.5.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");

function formatAmount(amount: number, currency: string): string {
  if (currency === "XCG") return `${amount.toFixed(2)} XCG`;
  return `$${amount.toFixed(2)} USD`;
}

function generateInvoicePdf(invoice: any, tenant: any, currency: string, periodStart: string, periodEnd: string, ps: Record<string, string>): string {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = 210;
  const margin = 20;
  const contentWidth = pageWidth - margin * 2;
  let y = 20;

  // Header bar
  doc.setFillColor(26, 26, 46);
  doc.rect(0, 0, pageWidth, 38, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(24);
  doc.setFont("helvetica", "bold");
  doc.text("INVOICE", margin, 18);

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(ps.company_name || "SuaveCars Platform", margin, 26);

  // Invoice number & date (right side of header)
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(invoice.invoice_number, pageWidth - margin, 18, { align: "right" });

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  const invoiceDate = new Date(invoice.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  doc.text(`Date: ${invoiceDate}`, pageWidth - margin, 26, { align: "right" });

  // Status badge
  const statusText = invoice.payment_status.toUpperCase();
  const isPaid = invoice.payment_status === "paid";
  doc.setFontSize(8);
  const badgeWidth = doc.getTextWidth(statusText) + 8;
  const badgeX = pageWidth - margin - badgeWidth;
  if (isPaid) {
    doc.setFillColor(209, 250, 229);
    doc.setTextColor(6, 95, 70);
  } else {
    doc.setFillColor(254, 243, 199);
    doc.setTextColor(146, 64, 14);
  }
  doc.roundedRect(badgeX, 29, badgeWidth, 6, 3, 3, "F");
  doc.setFont("helvetica", "bold");
  doc.text(statusText, badgeX + badgeWidth / 2, 33.5, { align: "center" });

  y = 50;
  doc.setTextColor(51, 51, 51);

  // Bill To section
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(107, 114, 128);
  doc.text("Bill To:", margin, y);
  doc.setTextColor(51, 51, 51);
  doc.setFont("helvetica", "bold");
  doc.text(tenant?.name || "—", margin + 30, y);

  y += 7;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(107, 114, 128);
  doc.text("Billing Period:", margin, y);
  doc.setTextColor(51, 51, 51);
  doc.text(`${periodStart} – ${periodEnd}`, margin + 30, y);

  y += 7;
  doc.setTextColor(107, 114, 128);
  doc.text("Currency:", margin, y);
  doc.setTextColor(51, 51, 51);
  doc.text(currency, margin + 30, y);

  y += 12;

  // Charges table header
  doc.setFillColor(243, 244, 246);
  doc.rect(margin, y, contentWidth, 8, "F");
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(107, 114, 128);
  doc.text("DESCRIPTION", margin + 3, y + 5.5);
  doc.text("QTY", margin + 105, y + 5.5);
  doc.text("UNIT PRICE", margin + 120, y + 5.5);
  doc.text("AMOUNT", pageWidth - margin - 3, y + 5.5, { align: "right" });

  y += 8;
  // Line under header
  doc.setDrawColor(229, 231, 235);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);

  y += 7;
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(51, 51, 51);
  doc.text("Platform usage – vehicle management (peak count)", margin + 3, y);
  doc.text(String(invoice.vehicle_count), margin + 105, y);
  doc.text(formatAmount(invoice.unit_price, currency), margin + 120, y);
  doc.text(formatAmount(invoice.subtotal, currency), pageWidth - margin - 3, y, { align: "right" });

  y += 5;
  doc.setDrawColor(229, 231, 235);
  doc.line(margin, y, pageWidth - margin, y);

  // Totals section (right-aligned)
  y += 10;
  const totalsX = pageWidth - margin - 70;

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(51, 51, 51);
  doc.text("Subtotal", totalsX, y);
  doc.text(formatAmount(invoice.subtotal, currency), pageWidth - margin, y, { align: "right" });

  y += 6;
  doc.text("Tax", totalsX, y);
  doc.text(formatAmount(invoice.tax_amount, currency), pageWidth - margin, y, { align: "right" });

  y += 3;
  doc.setDrawColor(26, 26, 46);
  doc.setLineWidth(0.8);
  doc.line(totalsX, y, pageWidth - margin, y);

  y += 7;
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(26, 26, 46);
  doc.text("Total Due", totalsX, y);
  doc.text(formatAmount(invoice.total_amount, currency), pageWidth - margin, y, { align: "right" });

  // Bank section
  y += 16;
  doc.setFillColor(249, 250, 251);
  doc.setDrawColor(229, 231, 235);
  doc.roundedRect(margin, y, contentWidth, 38, 3, 3, "FD");

  y += 8;
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(26, 26, 46);
  doc.text("Bank Payment Details", margin + 8, y);

  y += 7;
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");

  const bankName = ps.bank_name || "Orco Bank Curaçao";
  const bankAccount = ps.bank_account || "";
  const bankHolder = ps.bank_account_holder || "";
  const bankBic = ps.bank_bic_swift || "";

  doc.setTextColor(107, 114, 128);
  doc.text("Bank:", margin + 8, y);
  doc.setTextColor(51, 51, 51);
  doc.text(bankName, margin + 38, y);

  y += 6;
  doc.setTextColor(107, 114, 128);
  doc.text("Account #:", margin + 8, y);
  doc.setTextColor(51, 51, 51);
  doc.text(bankAccount, margin + 38, y);

  y += 6;
  doc.setTextColor(107, 114, 128);
  doc.text("Account Holder:", margin + 8, y);
  doc.setTextColor(51, 51, 51);
  doc.text(bankHolder, margin + 38, y);

  if (bankBic) {
    y += 6;
    doc.setTextColor(107, 114, 128);
    doc.text("BIC/SWIFT:", margin + 8, y);
    doc.setTextColor(51, 51, 51);
    doc.text(bankBic, margin + 38, y);
  }

  y += 7;
  doc.setFontSize(8);
  doc.setTextColor(107, 114, 128);
  doc.text(`Please reference invoice number ${invoice.invoice_number} in your transfer.`, margin + 8, y);

  // Footer
  y = 275;
  doc.setDrawColor(229, 231, 235);
  doc.setLineWidth(0.3);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;
  doc.setFontSize(8);
  doc.setTextColor(156, 163, 175);
  doc.text(`${ps.company_name || "SuaveCars Platform"} · noreply@suavecars.com`, pageWidth / 2, y, { align: "center" });
  doc.text("Thank you for your business!", pageWidth / 2, y + 5, { align: "center" });

  // Return base64
  const pdfOutput = doc.output("datauristring");
  // Extract just the base64 part after the data URI prefix
  const base64 = pdfOutput.split(",")[1];
  return base64;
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

    // Load platform settings
    const { data: psRows } = await supabase.from("platform_settings").select("key, value");
    const ps: Record<string, string> = {};
    (psRows || []).forEach((r: any) => { ps[r.key] = r.value; });

    const appBaseUrl = "https://suavecarssaas.lovable.app";
    const paymentUrl = currency === "USD" ? `${appBaseUrl}/pay-invoice/${invoice_id}` : null;

    // Generate actual PDF
    const pdfBase64 = generateInvoicePdf(invoice, tenant, currency, periodStart, periodEnd, ps);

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
    <h1>${ps.company_name || "SuaveCars"} Platform Invoice</h1>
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
      <div class="bank-row"><span class="bank-label">Bank:</span> ${ps.bank_name || ""}</div>
      <div class="bank-row"><span class="bank-label">Account #:</span> ${ps.bank_account || ""}</div>
      <div class="bank-row"><span class="bank-label">Account Holder:</span> ${ps.bank_account_holder || ""}</div>
      ${ps.bank_bic_swift ? `<div class="bank-row"><span class="bank-label">BIC/SWIFT:</span> ${ps.bank_bic_swift}</div>` : ""}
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

    <p>Thank you,<br/>The ${ps.company_name || "SuaveCars"} Team</p>
  </div>
  <div class="footer">
    ${ps.company_name || "SuaveCars Platform"} · noreply@suavecars.com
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
            filename: `${invoice.invoice_number}.pdf`,
            content: pdfBase64,
            type: "application/pdf",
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
