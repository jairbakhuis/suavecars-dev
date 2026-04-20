import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { jsPDF } from "https://esm.sh/jspdf@2.5.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

async function loadLogoAsBase64(url: string, timeoutMs = 4000): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) return null;
    const arrayBuffer = await response.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);
    let binary = "";
    for (let i = 0; i < uint8Array.length; i++) {
      binary += String.fromCharCode(uint8Array[i]);
    }
    const base64 = btoa(binary);
    const contentType = response.headers.get("content-type") || "image/png";
    return `data:${contentType};base64,${base64}`;
  } catch (e) {
    console.error("Failed to load logo:", e);
    return null;
  }
}

function addLogoToDoc(doc: any, logoBase64: string, x: number, y: number, maxHeight = 18, maxWidth = 50): number {
  try {
    const format = logoBase64.includes("image/png") ? "PNG" : "JPEG";
    const imgProps = doc.getImageProperties(logoBase64);
    const aspectRatio = imgProps.width / imgProps.height;
    let renderWidth = maxWidth;
    let renderHeight = renderWidth / aspectRatio;
    if (renderHeight > maxHeight) {
      renderHeight = maxHeight;
      renderWidth = renderHeight * aspectRatio;
    }
    doc.addImage(logoBase64, format, x, y, renderWidth, renderHeight);
    return renderHeight;
  } catch (e) {
    console.error("Failed to add logo to PDF:", e);
    return 0;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const supabase = createClient(supabaseUrl, serviceKey);

    const body = await req.json();
    const { quoteId, recipientEmail, action, clientName: declineClientName } = body;

    // ── Handle decline notification ──
    if (action === "notify_decline" && quoteId) {
      const { data: quote } = await supabase
        .from("quotes")
        .select("quote_number, tenant_id")
        .eq("id", quoteId)
        .single();
      if (!quote) throw new Error("Quote not found");

      const { data: settings } = await supabase
        .from("business_settings")
        .select("key, value")
        .eq("tenant_id", quote.tenant_id);

      const getSetting = (key: string, fallback = "") =>
        settings?.find((s: any) => s.key === key)?.value || fallback;

      const companyEmail = getSetting("business_email");
      const companyName = getSetting("business_name", "Rental Company");

      if (companyEmail && resendApiKey) {
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${resendApiKey}`,
          },
          body: JSON.stringify({
            from: `${companyName} <noreply@suavecars.com>`,
            to: [companyEmail],
            subject: `Quote ${quote.quote_number} was declined`,
            html: `<p>Your quote <strong>${quote.quote_number}</strong> was declined by <strong>${declineClientName || "a customer"}</strong>.</p>`,
          }),
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Handle acceptance notification ──
    if (action === "notify_accept" && quoteId) {
      const { data: quote } = await supabase
        .from("quotes")
        .select("quote_number, tenant_id, converted_reservation_id")
        .eq("id", quoteId)
        .single();
      if (!quote) throw new Error("Quote not found");

      const { data: settings } = await supabase
        .from("business_settings")
        .select("key, value")
        .eq("tenant_id", quote.tenant_id);

      const getSetting = (key: string, fallback = "") =>
        settings?.find((s: any) => s.key === key)?.value || fallback;

      const companyEmail = getSetting("business_email");
      const companyName = getSetting("business_name", "Rental Company");

      // Get reservation number if available
      let resNumber = "";
      if (quote.converted_reservation_id) {
        const { data: res } = await supabase
          .from("reservations")
          .select("reservation_number")
          .eq("id", quote.converted_reservation_id)
          .single();
        resNumber = res?.reservation_number || "";
      }

      if (companyEmail && resendApiKey) {
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${resendApiKey}`,
          },
          body: JSON.stringify({
            from: `${companyName} <noreply@suavecars.com>`,
            to: [companyEmail],
            subject: `Quote ${quote.quote_number} accepted – Reservation ${resNumber} created`,
            html: `<p>Quote <strong>${quote.quote_number}</strong> was accepted by <strong>${declineClientName || "a customer"}</strong>.</p>${resNumber ? `<p>A new reservation <strong>${resNumber}</strong> has been created.</p>` : ""}`,
          }),
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Standard send quote / download flow ──
    // recipientEmail is only required when actually sending an email (not for downloads)
    if (!quoteId || (action !== "download" && !recipientEmail)) {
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

    // ── Resolve tenant for accept link + logo ──
    const { data: tenantData } = await supabase
      .from("tenants")
      .select("slug, custom_domain, logo_url, name")
      .eq("id", quote.tenant_id)
      .single();

    let acceptUrl = "";
    if (quote.acceptance_token && tenantData) {
      const baseUrl = tenantData.custom_domain
        ? `https://${tenantData.custom_domain}`
        : `https://saas.suavecars.com/${tenantData.slug}`;
      acceptUrl = `${baseUrl}/quote/accept?token=${quote.acceptance_token}`;
    }

    // Resolve logo URL: prefer business setting, fall back to tenant.logo_url
    const logoUrl = getSetting("website_logo_url") || tenantData?.logo_url || "";
    let logoBase64: string | null = null;
    if (logoUrl) {
      logoBase64 = await loadLogoAsBase64(logoUrl);
    }

    // ── Generate PDF ──
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 20;
    let y = 25;

    // Header — logo on the left, company info on the right
    let logoBottomY = y;
    if (logoBase64) {
      const logoH = addLogoToDoc(doc, logoBase64, margin, y, 18, 50);
      logoBottomY = y + logoH;
    }

    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);

    const rightX = pageWidth - margin;
    doc.text(companyName, rightX, y, { align: "right" });
    y += 5;
    if (companyAddress) { doc.text(companyAddress, rightX, y, { align: "right" }); y += 5; }
    if (companyKvk) { doc.text(`KVK: ${companyKvk}`, rightX, y, { align: "right" }); y += 5; }
    if (companyEmail) { doc.text(companyEmail, rightX, y, { align: "right" }); y += 5; }
    if (companyPhone) { doc.text(companyPhone, rightX, y, { align: "right" }); y += 5; }

    y = Math.max(y, logoBottomY + 5, 55);

    doc.setFontSize(24);
    doc.setTextColor(0, 0, 0);
    doc.text("QUOTATION", margin, y);
    y += 10;

    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text(`Quote #: ${quote.quote_number}`, margin, y);
    doc.text(`Date: ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}`, rightX, y, { align: "right" });
    y += 5;
    if (quote.valid_until) {
      doc.text(`Valid until: ${new Date(quote.valid_until + "T00:00:00").toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}`, margin, y);
    }
    y += 8;

    doc.setDrawColor(200, 200, 200);
    doc.line(margin, y, pageWidth - margin, y);
    y += 8;

    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text("PREPARED FOR", margin, y);
    y += 6;
    doc.setTextColor(0, 0, 0);
    doc.text(clientName, margin, y);
    y += 5;
    if (quote.clients?.email) { doc.text(quote.clients.email, margin, y); y += 5; }
    else if (quote.prospect_email) { doc.text(quote.prospect_email, margin, y); y += 5; }
    if (quote.clients?.phone) { doc.text(quote.clients.phone, margin, y); y += 5; }
    else if (quote.prospect_phone) { doc.text(quote.prospect_phone, margin, y); y += 5; }
    y += 5;

    // Resolve location names from UUIDs
    let pickupLocationName = quote.pickup_location || "";
    let dropoffLocationName = quote.dropoff_location || "";
    
    if (quote.pickup_location) {
      const { data: pickupLoc } = await supabase
        .from("pickup_locations")
        .select("name")
        .eq("id", quote.pickup_location)
        .maybeSingle();
      pickupLocationName = pickupLoc?.name || quote.pickup_location;
    }
    if (quote.dropoff_location) {
      const { data: dropoffLoc } = await supabase
        .from("pickup_locations")
        .select("name")
        .eq("id", quote.dropoff_location)
        .maybeSingle();
      dropoffLocationName = dropoffLoc?.name || quote.dropoff_location;
    }

    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text("RENTAL DETAILS", margin, y);
    y += 6;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(10);

    if (pickupLocationName) { doc.text(`Pickup: ${pickupLocationName}`, margin, y); y += 5; }
    doc.text(`Start: ${formatDate(quote.rental_start_date)}`, margin, y); y += 5;
    if (dropoffLocationName) { doc.text(`Dropoff: ${dropoffLocationName}`, margin, y); y += 5; }
    doc.text(`End: ${formatDate(quote.rental_end_date)}`, margin, y); y += 5;
    if (quote.rental_days) { doc.text(`Duration: ${quote.rental_days} day${quote.rental_days > 1 ? "s" : ""}`, margin, y); y += 5; }
    y += 5;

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

    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text("PRICING", margin, y);
    y += 8;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(10);

    const colRight = pageWidth - margin;

    if (quote.rental_days && quote.daily_rate) {
      const rentalTotal = quote.rental_days * quote.daily_rate;
      doc.text(`${quote.rental_days} days × ${fmt(quote.daily_rate)}/day`, margin, y);
      doc.text(fmt(rentalTotal), colRight, y, { align: "right" });
      y += 6;
    }

    const extras = Array.isArray(quote.extras) ? quote.extras : [];
    for (const extra of extras) {
      doc.text(`${extra.name}${extra.quantity > 1 ? ` × ${extra.quantity}` : ""}`, margin, y);
      doc.text(fmt(extra.total_price || 0), colRight, y, { align: "right" });
      y += 6;
    }

    if ((quote.discount_amount || 0) > 0) {
      doc.setTextColor(22, 101, 52);
      doc.text("Discount", margin, y);
      doc.text(`-${fmt(quote.discount_amount!)}`, colRight, y, { align: "right" });
      y += 6;
      doc.setTextColor(0, 0, 0);
    }

    doc.setDrawColor(200, 200, 200);
    doc.line(colRight - 60, y, colRight, y);
    y += 5;

    if (quote.subtotal != null) {
      const subtotalLabel = ratesIncludeTax ? "Subtotal (incl. tax)" : "Subtotal (excl. tax)";
      doc.text(subtotalLabel, margin, y);
      doc.text(fmt(quote.subtotal), colRight, y, { align: "right" });
      y += 6;
    }

    if (quote.tax_amount != null && taxRate > 0) {
      doc.text(`Tax (${taxRate}%)`, margin, y);
      doc.text(fmt(quote.tax_amount), colRight, y, { align: "right" });
      y += 6;
    }

    doc.setDrawColor(200, 200, 200);
    doc.line(colRight - 60, y, colRight, y);
    y += 6;
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("TOTAL", margin, y);
    doc.text(fmt(quote.total_amount || 0), colRight, y, { align: "right" });
    doc.setFont("helvetica", "normal");
    y += 10;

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

    // ── Download-only mode: return PDF base64 without sending email ──
    if (action === "download") {
      return new Response(
        JSON.stringify({ success: true, pdfBase64, filename: `${quote.quote_number}.pdf` }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── Send email ──
    if (!resendApiKey) {
      return new Response(JSON.stringify({ error: "Email not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const validUntilStr = quote.valid_until
      ? new Date(quote.valid_until + "T00:00:00").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
      : null;

    const acceptButtonHtml = acceptUrl
      ? `
      <div style="text-align: center; margin: 30px 0;">
        <a href="${acceptUrl}" 
           style="display: inline-block; background-color: #16a34a; color: #ffffff; padding: 14px 32px; 
                  text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: bold;">
          ACCEPT QUOTE &amp; BOOK NOW
        </a>
      </div>
      `
      : "";

    const emailHtml = `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #333;">
  <h2 style="color: #333;">Quotation from ${companyName}</h2>
  <p>Dear ${clientName},</p>
  <p>Please find your rental quote attached.</p>
  
  <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
    <tr><td style="padding: 6px 0; color: #666;">Quote #:</td><td style="padding: 6px 0; font-weight: bold;">${quote.quote_number}</td></tr>
    ${vehicleName !== "Vehicle TBD" ? `<tr><td style="padding: 6px 0; color: #666;">Vehicle:</td><td style="padding: 6px 0;">${vehicleName}</td></tr>` : ""}
    ${quote.rental_start_date && quote.rental_end_date ? `<tr><td style="padding: 6px 0; color: #666;">Dates:</td><td style="padding: 6px 0;">${formatDate(quote.rental_start_date)} – ${formatDate(quote.rental_end_date)}</td></tr>` : ""}
    ${quote.total_amount != null ? `<tr><td style="padding: 6px 0; color: #666;">Total:</td><td style="padding: 6px 0; font-weight: bold; font-size: 18px;">${fmt(quote.total_amount)}</td></tr>` : ""}
    ${validUntilStr ? `<tr><td style="padding: 6px 0; color: #666;">Valid until:</td><td style="padding: 6px 0;">${validUntilStr}</td></tr>` : ""}
  </table>

  <p>To accept this quote and complete your booking, click the button below:</p>
  
  ${acceptButtonHtml}

  ${validUntilStr ? `<p style="color: #666; font-size: 13px;">This quote is valid until ${validUntilStr}. After this date the offer may no longer be available.</p>` : ""}
  
  <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;" />
  <p style="color: #666; font-size: 14px; margin: 0;">${companyName}</p>
  ${companyPhone ? `<p style="color: #666; font-size: 14px; margin: 4px 0;">${companyPhone}</p>` : ""}
  ${companyEmail ? `<p style="color: #666; font-size: 14px; margin: 4px 0;">${companyEmail}</p>` : ""}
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
