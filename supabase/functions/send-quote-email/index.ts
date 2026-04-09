import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { jsPDF } from "https://esm.sh/jspdf@2.5.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const supabase = createClient(supabaseUrl, serviceKey);

    const { quoteId, recipientEmail } = await req.json();

    if (!quoteId || !recipientEmail) {
      return new Response(JSON.stringify({ error: "quoteId and recipientEmail required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch quote with joins
    const { data: quote, error: qErr } = await supabase
      .from("quotes")
      .select(`
        *,
        clients(first_name, last_name, email, phone, address, city, country),
        vehicles(license_plate, car_models(brand, model, year))
      `)
      .eq("id", quoteId)
      .single();
    if (qErr || !quote) throw new Error("Quote not found");

    // Fetch tenant settings
    const { data: settings } = await supabase
      .from("business_settings")
      .select("key, value")
      .eq("tenant_id", quote.tenant_id);

    const getSetting = (key: string, fallback = "") =>
      settings?.find((s: any) => s.key === key)?.value || fallback;

    const companyName = getSetting("business_name", "Rental Company");
    const companyAddress = getSetting("business_address");
    const companyPhone = getSetting("business_phone") || getSetting("whatsapp_number");
    const companyEmail = getSetting("business_email");
    const companyKvk = getSetting("company_kvk");
    const taxRate = parseFloat(getSetting("tax_rate", "0"));
    const ratesIncludeTax = getSetting("rates_include_tax") === "true";
    const currencyCode = getSetting("currency", "EUR");
    const logoUrl = getSetting("company_logo_url");
    const emailSenderName = getSetting("email_sender_name", companyName);

    // Format currency
    const fmt = (amount: number) => {
      try {
        return new Intl.NumberFormat("en-US", {
          style: "currency",
          currency: currencyCode,
          minimumFractionDigits: 2,
        }).format(amount);
      } catch {
        return `${currencyCode} ${amount.toFixed(2)}`;
      }
    };

    // Build client name
    const clientName = quote.clients
      ? `${quote.clients.first_name} ${quote.clients.last_name}`
      : quote.prospect_name || "Customer";

    const vehicleName = quote.vehicles?.car_models
      ? `${quote.vehicles.car_models.brand} ${quote.vehicles.car_models.model}${quote.vehicles.car_models.year ? ` (${quote.vehicles.car_models.year})` : ""}`
      : "Vehicle TBD";

    const licensePlate = quote.vehicles?.license_plate || "";

    // Date formatting
    const formatDate = (d: string | null) => {
      if (!d) return "TBD";
      const date = new Date(d);
      return date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
    };

    // ── Generate PDF ──
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 20;
    let y = 25;

    // Header
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);

    // Right side: company info
    const rightX = pageWidth - margin;
    doc.text(companyName, rightX, y, { align: "right" });
    y += 5;
    if (companyAddress) { doc.text(companyAddress, rightX, y, { align: "right" }); y += 5; }
    if (companyKvk) { doc.text(`KVK: ${companyKvk}`, rightX, y, { align: "right" }); y += 5; }
    if (companyEmail) { doc.text(companyEmail, rightX, y, { align: "right" }); y += 5; }
    if (companyPhone) { doc.text(companyPhone, rightX, y, { align: "right" }); y += 5; }

    y = Math.max(y, 55);

    // QUOTATION title
    doc.setFontSize(24);
    doc.setTextColor(0, 0, 0);
    doc.text("QUOTATION", margin, y);
    y += 10;

    // Quote meta
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text(`Quote #: ${quote.quote_number}`, margin, y);
    doc.text(`Date: ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}`, rightX, y, { align: "right" });
    y += 5;
    if (quote.valid_until) {
      doc.text(`Valid until: ${new Date(quote.valid_until + "T00:00:00").toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}`, margin, y);
    }
    y += 8;

    // Divider
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, y, pageWidth - margin, y);
    y += 8;

    // Client info
    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text("PREPARED FOR", margin, y);
    y += 6;
    doc.setTextColor(0, 0, 0);
    doc.text(clientName, margin, y);
    y += 5;
    if (quote.clients?.email) { doc.text(quote.clients.email, margin, y); y += 5; }
    if (quote.clients?.phone) { doc.text(quote.clients.phone, margin, y); y += 5; }
    y += 5;

    // Rental details
    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text("RENTAL DETAILS", margin, y);
    y += 6;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(10);

    if (quote.pickup_location) { doc.text(`Pickup: ${quote.pickup_location}`, margin, y); y += 5; }
    doc.text(`Start: ${formatDate(quote.rental_start_date)}`, margin, y); y += 5;
    if (quote.dropoff_location) { doc.text(`Dropoff: ${quote.dropoff_location}`, margin, y); y += 5; }
    doc.text(`End: ${formatDate(quote.rental_end_date)}`, margin, y); y += 5;
    if (quote.rental_days) { doc.text(`Duration: ${quote.rental_days} day${quote.rental_days > 1 ? "s" : ""}`, margin, y); y += 5; }
    y += 5;

    // Vehicle
    if (quote.vehicles) {
      doc.setFontSize(11);
      doc.setTextColor(100, 100, 100);
      doc.text("VEHICLE", margin, y);
      y += 6;
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(10);
      doc.text(`${vehicleName}  |  ${fmt(quote.daily_rate || 0)}/day`, margin, y);
      if (licensePlate) { doc.text(`License: ${licensePlate}`, rightX, y, { align: "right" }); }
      y += 8;
    }

    // Pricing
    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text("PRICING", margin, y);
    y += 8;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(10);

    const colRight = pageWidth - margin;

    // Rental line
    if (quote.rental_days && quote.daily_rate) {
      const rentalTotal = quote.rental_days * quote.daily_rate;
      doc.text(`${quote.rental_days} days × ${fmt(quote.daily_rate)}/day`, margin, y);
      doc.text(fmt(rentalTotal), colRight, y, { align: "right" });
      y += 6;
    }

    // Extras
    const extras = Array.isArray(quote.extras) ? quote.extras : [];
    for (const extra of extras) {
      doc.text(`${extra.name}${extra.quantity > 1 ? ` × ${extra.quantity}` : ""}`, margin, y);
      doc.text(fmt(extra.total_price || 0), colRight, y, { align: "right" });
      y += 6;
    }

    // Discount
    if ((quote.discount_amount || 0) > 0) {
      doc.setTextColor(22, 101, 52);
      doc.text("Discount", margin, y);
      doc.text(`-${fmt(quote.discount_amount!)}`, colRight, y, { align: "right" });
      y += 6;
      doc.setTextColor(0, 0, 0);
    }

    // Divider
    doc.setDrawColor(200, 200, 200);
    doc.line(colRight - 60, y, colRight, y);
    y += 5;

    // Subtotal
    if (quote.subtotal != null) {
      const subtotalLabel = ratesIncludeTax ? "Subtotal (incl. tax)" : "Subtotal (excl. tax)";
      doc.text(subtotalLabel, margin, y);
      doc.text(fmt(quote.subtotal), colRight, y, { align: "right" });
      y += 6;
    }

    // Tax
    if (quote.tax_amount != null && taxRate > 0) {
      doc.text(`Tax (${taxRate}%)`, margin, y);
      doc.text(fmt(quote.tax_amount), colRight, y, { align: "right" });
      y += 6;
    }

    // Total
    doc.setDrawColor(200, 200, 200);
    doc.line(colRight - 60, y, colRight, y);
    y += 6;
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("TOTAL", margin, y);
    doc.text(fmt(quote.total_amount || 0), colRight, y, { align: "right" });
    doc.setFont("helvetica", "normal");
    y += 10;

    // Notes
    if (quote.notes) {
      doc.setFontSize(11);
      doc.setTextColor(100, 100, 100);
      doc.text("NOTES", margin, y);
      y += 6;
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(10);
      const noteLines = doc.splitTextToSize(quote.notes, pageWidth - margin * 2);
      doc.text(noteLines, margin, y);
      y += noteLines.length * 5 + 5;
    }

    // Footer
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, y, pageWidth - margin, y);
    y += 8;
    doc.setFontSize(9);
    doc.setTextColor(100, 100, 100);
    doc.text("This is a quotation, not an invoice.", margin, y);
    y += 5;
    if (quote.valid_until) {
      doc.text(`This quote is valid until ${new Date(quote.valid_until + "T00:00:00").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}.`, margin, y);
      y += 5;
    }
    if (companyEmail || companyPhone) {
      const contact = [companyEmail, companyPhone].filter(Boolean).join(" or ");
      doc.text(`To accept this quote, please contact us at ${contact}.`, margin, y);
    }

    const pdfBase64 = doc.output("datauristring").split(",")[1];

    // ── Send email ──
    if (!resendApiKey) {
      return new Response(JSON.stringify({ error: "Email not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const emailHtml = `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
  <h2 style="color: #333;">Quotation from ${companyName}</h2>
  <p>Dear ${clientName},</p>
  <p>Please find attached our quotation <strong>${quote.quote_number}</strong> for your review.</p>
  ${quote.total_amount != null ? `<p style="font-size: 18px; font-weight: bold; color: #333;">Total: ${fmt(quote.total_amount)}</p>` : ""}
  ${quote.valid_until ? `<p>This quote is valid until <strong>${new Date(quote.valid_until + "T00:00:00").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</strong>.</p>` : ""}
  <p>If you have any questions or would like to proceed, please don't hesitate to contact us.</p>
  <p style="margin-top: 30px; color: #666; font-size: 14px;">Kind regards,<br/>${companyName}</p>
</body>
</html>`;

    const emailReplyTo = companyEmail || "noreply@suavecars.com";

    const emailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: `${emailSenderName} <noreply@suavecars.com>`,
        to: [recipientEmail],
        reply_to: emailReplyTo,
        subject: `Quotation ${quote.quote_number} from ${companyName}`,
        html: emailHtml,
        attachments: [
          {
            filename: `${quote.quote_number}.pdf`,
            content: pdfBase64,
          },
        ],
      }),
    });

    if (!emailRes.ok) {
      const errBody = await emailRes.text();
      console.error("Resend error:", errBody);
      throw new Error(`Email send failed: ${emailRes.status}`);
    }

    return new Response(
      JSON.stringify({ success: true, message: `Quote sent to ${recipientEmail}` }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    console.error("Error in send-quote-email:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
