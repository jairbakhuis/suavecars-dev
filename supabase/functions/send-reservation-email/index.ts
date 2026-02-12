import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { jsPDF } from "https://esm.sh/jspdf@2.5.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface CustomEmail {
  to: string;
  subject: string;
  body: string;
}

interface EmailRequest {
  reservationId: string;
  contractId?: string;
  recipientEmail?: string;
  customEmail?: CustomEmail;
}

const TERMS_AND_CONDITIONS = [
  "The Lessee agrees to return the vehicle in the same condition as received, except for normal wear and tear.",
  "The Lessee is responsible for all fuel costs during the rental period.",
  "The vehicle must not be used for illegal purposes, racing, or towing.",
  "The Lessee must possess a valid driver's license at all times while operating the vehicle.",
  "The Lessee agrees to pay for any traffic violations, parking fines, or toll charges incurred during the rental period.",
  "The Lessor is not responsible for personal belongings left in the vehicle.",
  "In case of an accident, the Lessee must immediately notify the Lessor and local authorities.",
  "The security deposit will be refunded within 7 business days after vehicle return, pending damage inspection.",
  "Early return of the vehicle does not entitle the Lessee to a refund for unused days.",
  "The Lessee agrees to the rental charges as specified in this contract.",
];

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function generateDocumentPackagePDF(data: {
  // Invoice data
  invoiceNumber: string;
  invoiceDate: Date;
  // Contract data
  contractNumber: string;
  reservationNumber: string;
  client: any;
  vehicle: any;
  carModel: any;
  pickupLocation: any;
  returnLocation: any;
  startDate: string;
  endDate: string;
  dailyRate: number;
  totalAmount: number;
  extras: any[];
  pickupFee: number;
  dropoffFee: number;
  // Settings
  companyName: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
  taxRate: number;
  taxAmount: number;
  subtotal: number;
  depositEnabled: boolean;
  depositAmount: number;
  currencySymbol: string;
  // Downpayment
  downpaymentEnabled: boolean;
  downpaymentAmount: number;
  downpaymentBankName?: string;
  downpaymentBankAccount?: string;
  downpaymentBicSwift?: string;
  reservationStatus?: string;
}): string {
  const cs = data.currencySymbol || "$";
  const fmt = (amount: number) => `${cs}${amount.toFixed(2)}`;
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  const contentWidth = pageWidth - margin * 2;

  // Calculate days
  const start = new Date(data.startDate);
  const end = new Date(data.endDate);
  const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
  const rentalSubtotal = days * data.dailyRate;

  // =====================
  // PAGE 1: INVOICE
  // =====================
  let y = margin;

  // Helper for page breaks
  const checkPageBreak = (requiredHeight: number) => {
    if (y + requiredHeight > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  // Header - INVOICE
  doc.setFontSize(24);
  doc.setFont("helvetica", "bold");
  doc.text("INVOICE", pageWidth / 2, y, { align: "center" });
  y += 12;

  // Invoice number and date
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 102, 102);
  doc.text(`Invoice #: ${data.invoiceNumber}`, margin, y);
  doc.text(`Date: ${formatDate(data.invoiceDate.toISOString())}`, pageWidth - margin, y, { align: "right" });
  y += 12;

  // Line separator
  doc.setDrawColor(221, 221, 221);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 10;

  // Company info
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 51, 51);
  doc.text(data.companyName, margin, y);
  y += 5;
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 102, 102);
  if (data.companyAddress) {
    doc.text(data.companyAddress, margin, y);
    y += 4;
  }
  if (data.companyPhone) {
    doc.text(`Phone: ${data.companyPhone}`, margin, y);
    y += 4;
  }
  if (data.companyEmail) {
    doc.text(`Email: ${data.companyEmail}`, margin, y);
    y += 4;
  }
  y += 8;

  // Bill To section
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(102, 102, 102);
  doc.text("BILL TO", margin, y);
  y += 6;
  doc.setTextColor(51, 51, 51);
  doc.setFontSize(11);
  const clientName = `${data.client?.first_name || ""} ${data.client?.last_name || ""}`.trim() || "N/A";
  doc.text(clientName, margin, y);
  y += 5;
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 102, 102);
  if (data.client?.address) {
    doc.text(data.client.address, margin, y);
    y += 4;
  }
  doc.text(`Phone: ${data.client?.phone || "N/A"}`, margin, y);
  y += 4;
  if (data.client?.email) {
    doc.text(`Email: ${data.client.email}`, margin, y);
    y += 4;
  }
  y += 8;

  // Reference numbers
  doc.setFontSize(9);
  doc.setTextColor(102, 102, 102);
  doc.text(`Reservation: ${data.reservationNumber}`, margin, y);
  doc.text(`Contract: ${data.contractNumber}`, pageWidth / 2, y);
  y += 6;

  // Vehicle and rental period
  const vehicleName = `${data.carModel?.brand || ""} ${data.carModel?.model || ""}`.trim();
  doc.text(`Vehicle: ${vehicleName} (${data.vehicle?.license_plate || "N/A"})`, margin, y);
  y += 5;
  doc.text(
    `Rental Period: ${formatDate(data.startDate)} - ${formatDate(data.endDate)}`,
    margin,
    y
  );
  y += 12;

  // Items table header
  doc.setFillColor(245, 245, 245);
  doc.rect(margin, y - 4, contentWidth, 10, "F");
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 51, 51);
  doc.text("Description", margin + 3, y + 2);
  doc.text("Qty", pageWidth - margin - 70, y + 2, { align: "right" });
  doc.text("Unit Price", pageWidth - margin - 40, y + 2, { align: "right" });
  doc.text("Amount", pageWidth - margin - 3, y + 2, { align: "right" });
  y += 10;

  // Line items
  doc.setFont("helvetica", "normal");

  // Rental
  doc.setTextColor(51, 51, 51);
  doc.text(`Vehicle Rental (${days} days)`, margin + 3, y);
  doc.text(days.toString(), pageWidth - margin - 70, y, { align: "right" });
  doc.text(fmt(data.dailyRate), pageWidth - margin - 40, y, { align: "right" });
  doc.text(fmt(rentalSubtotal), pageWidth - margin - 3, y, { align: "right" });
  y += 6;
  doc.setDrawColor(229, 231, 235);
  doc.setLineWidth(0.1);
  doc.line(margin, y - 1, pageWidth - margin, y - 1);

  // Extras
  if (data.extras && data.extras.length > 0) {
    for (const extra of data.extras) {
      checkPageBreak(8);
      const extraName = extra.rental_extras?.name || "Extra";
      doc.text(extraName, margin + 3, y);
      doc.text(extra.quantity.toString(), pageWidth - margin - 70, y, { align: "right" });
      doc.text(fmt(extra.unit_price), pageWidth - margin - 40, y, { align: "right" });
      doc.text(fmt(extra.total_price), pageWidth - margin - 3, y, { align: "right" });
      y += 6;
      doc.line(margin, y - 1, pageWidth - margin, y - 1);
    }
  }

  // Fees
  if (data.pickupFee > 0) {
    checkPageBreak(8);
    doc.text(`Pickup Fee (${data.pickupLocation?.name || "Location"})`, margin + 3, y);
    doc.text("1", pageWidth - margin - 70, y, { align: "right" });
    doc.text(fmt(data.pickupFee), pageWidth - margin - 40, y, { align: "right" });
    doc.text(fmt(data.pickupFee), pageWidth - margin - 3, y, { align: "right" });
    y += 6;
    doc.line(margin, y - 1, pageWidth - margin, y - 1);
  }

  if (data.dropoffFee > 0) {
    checkPageBreak(8);
    doc.text(`Drop-off Fee (${data.returnLocation?.name || "Location"})`, margin + 3, y);
    doc.text("1", pageWidth - margin - 70, y, { align: "right" });
    doc.text(fmt(data.dropoffFee), pageWidth - margin - 40, y, { align: "right" });
    doc.text(fmt(data.dropoffFee), pageWidth - margin - 3, y, { align: "right" });
    y += 6;
    doc.line(margin, y - 1, pageWidth - margin, y - 1);
  }

  y += 6;

  // Totals section
  const totalsX = pageWidth - margin - 60;

  // Subtotal
  doc.setFontSize(9);
  doc.setTextColor(102, 102, 102);
  doc.text("Subtotal:", totalsX, y);
  doc.setTextColor(51, 51, 51);
  doc.text(fmt(data.subtotal), pageWidth - margin - 3, y, { align: "right" });
  y += 6;

  // Tax
  if (data.taxRate > 0 && data.taxAmount > 0) {
    doc.setTextColor(102, 102, 102);
    doc.text(`Tax (${data.taxRate}%):`, totalsX, y);
    doc.setTextColor(51, 51, 51);
    doc.text(fmt(data.taxAmount), pageWidth - margin - 3, y, { align: "right" });
    y += 6;
  }

  // Total
  y += 2;
  doc.setDrawColor(51, 51, 51);
  doc.setLineWidth(0.5);
  doc.line(totalsX - 10, y, pageWidth - margin, y);
  y += 8;
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("TOTAL:", totalsX, y);
  doc.text(fmt(data.totalAmount), pageWidth - margin - 3, y, { align: "right" });
  y += 10;

  // Deposit note
  if (data.depositEnabled && data.depositAmount > 0) {
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(102, 102, 102);
    doc.text(`Security Deposit (refundable): ${fmt(data.depositAmount)}`, totalsX - 30, y);
    y += 8;
  }

  // Downpayment note
  if (data.downpaymentEnabled && data.downpaymentAmount > 0 && data.reservationStatus === "pending") {
    checkPageBreak(40);
    y += 4;
    doc.setFillColor(254, 243, 199);
    doc.rect(margin, y - 4, contentWidth, 36, "F");
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(146, 64, 14);
    doc.text("Downpayment Required", margin + 5, y + 2);
    y += 8;
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(120, 53, 15);
    doc.text(`A downpayment of ${fmt(data.downpaymentAmount)} is required to confirm your reservation.`, margin + 5, y);
    y += 6;
    if (data.downpaymentBankName) {
      doc.text(`Bank Name: ${data.downpaymentBankName}`, margin + 5, y);
      y += 5;
    }
    if (data.downpaymentBankAccount) {
      doc.text(`Bank Account: ${data.downpaymentBankAccount}`, margin + 5, y);
      y += 5;
    }
    if (data.downpaymentBicSwift) {
      doc.text(`BIC/SWIFT: ${data.downpaymentBicSwift}`, margin + 5, y);
      y += 5;
    }
    y += 4;
  }

  // Payment terms
  y += 10;
  doc.setFontSize(9);
  doc.setTextColor(102, 102, 102);
  doc.text("Payment Terms: Due upon receipt", margin, y);
  y += 5;
  doc.text("Thank you for your business!", margin, y);

  // =====================
  // PAGE 2: CONTRACT
  // =====================
  doc.addPage();
  y = margin;

  // Header
  doc.setFontSize(20);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 51, 51);
  doc.text("VEHICLE RENTAL AGREEMENT", pageWidth / 2, y, { align: "center" });
  y += 15;

  // Contract Info
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(`Contract Number: ${data.contractNumber}`, margin, y);
  doc.text(`Date: ${formatDate(new Date().toISOString())}`, pageWidth - margin, y, { align: "right" });
  y += 8;
  doc.text(`Reservation: ${data.reservationNumber}`, margin, y);
  y += 15;

  // Parties Section
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("PARTIES", margin, y);
  y += 8;
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(`Lessor: ${data.companyName}`, margin, y);
  y += 6;
  doc.text(`Lessee: ${clientName}`, margin, y);
  y += 6;
  doc.text(`Phone: ${data.client?.phone || "N/A"} | Email: ${data.client?.email || "N/A"}`, margin, y);
  if (data.client?.driver_license_number) {
    y += 6;
    doc.text(`Driver's License: ${data.client.driver_license_number}`, margin, y);
  }
  y += 15;

  // Vehicle Section
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("VEHICLE INFORMATION", margin, y);
  y += 8;
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(`Make/Model: ${vehicleName}`, margin, y);
  y += 6;
  doc.text(`Year: ${data.carModel?.year || "N/A"} | License Plate: ${data.vehicle?.license_plate || "N/A"}`, margin, y);
  if (data.vehicle?.color) {
    y += 6;
    doc.text(`Color: ${data.vehicle.color}`, margin, y);
  }
  y += 15;

  // Rental Period Section
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("RENTAL PERIOD", margin, y);
  y += 8;
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(`Pickup: ${formatDate(data.startDate)}`, margin, y);
  if (data.pickupLocation) {
    doc.text(`at ${data.pickupLocation.name}`, 100, y);
  }
  y += 6;
  doc.text(`Return: ${formatDate(data.endDate)}`, margin, y);
  if (data.returnLocation) {
    doc.text(`at ${data.returnLocation.name}`, 100, y);
  }
  y += 15;

  // Rental Charges Section
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("RENTAL CHARGES", margin, y);
  y += 8;
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");

  doc.text(`Daily Rate: ${fmt(data.dailyRate)} x ${days} days`, margin, y);
  doc.text(fmt(rentalSubtotal), pageWidth - margin, y, { align: "right" });
  y += 6;

  if (data.extras && data.extras.length > 0) {
    for (const extra of data.extras) {
      doc.text(`${extra.rental_extras?.name || "Extra"} (x${extra.quantity})`, margin, y);
      doc.text(fmt(extra.total_price), pageWidth - margin, y, { align: "right" });
      y += 6;
    }
  }

  if (data.pickupFee > 0) {
    doc.text("Pickup Fee", margin, y);
    doc.text(fmt(data.pickupFee), pageWidth - margin, y, { align: "right" });
    y += 6;
  }
  if (data.dropoffFee > 0) {
    doc.text("Drop-off Fee", margin, y);
    doc.text(fmt(data.dropoffFee), pageWidth - margin, y, { align: "right" });
    y += 6;
  }

  if (data.taxRate > 0 && data.taxAmount > 0) {
    doc.text(`Tax (${data.taxRate}%)`, margin, y);
    doc.text(fmt(data.taxAmount), pageWidth - margin, y, { align: "right" });
    y += 6;
  }

  // Total
  y += 4;
  doc.setDrawColor(0);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;
  doc.setFont("helvetica", "bold");
  doc.text("TOTAL", margin, y);
  doc.text(fmt(data.totalAmount), pageWidth - margin, y, { align: "right" });
  y += 20;

  // Terms and Conditions
  doc.setFontSize(12);
  doc.text("TERMS AND CONDITIONS", margin, y);
  y += 8;
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");

  for (let i = 0; i < TERMS_AND_CONDITIONS.length; i++) {
    const term = `${i + 1}. ${TERMS_AND_CONDITIONS[i]}`;
    const lines = doc.splitTextToSize(term, pageWidth - 40);

    if (y + lines.length * 4 > pageHeight - 40) {
      doc.addPage();
      y = margin;
    }

    doc.text(lines, margin, y);
    y += lines.length * 4 + 2;
  }

  // Acceptance Note (no signature boxes since customer agreed during checkout)
  y += 10;
  if (y > pageHeight - 30) {
    doc.addPage();
    y = margin;
  }

  doc.setDrawColor(200, 200, 200);
  doc.line(margin, y, pageWidth - margin, y);
  y += 10;

  doc.setFontSize(9);
  doc.setFont("helvetica", "italic");
  doc.setTextColor(100, 100, 100);
  const acceptanceText = "By completing the online booking, the customer has read, understood, and agreed to all terms and conditions of this rental agreement.";
  const acceptanceLines = doc.splitTextToSize(acceptanceText, pageWidth - 40);
  doc.text(acceptanceLines, margin, y);

  // Convert to base64
  return doc.output("datauristring").split(",")[1];
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { reservationId, contractId, recipientEmail, customEmail }: EmailRequest = await req.json();

    if (!reservationId) {
      throw new Error("Missing required field: reservationId");
    }

    console.log("Processing email request for reservation:", reservationId);

    // Initialize Supabase client
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Fetch reservation with related data
    const { data: reservation, error: reservationError } = await supabase
      .from("reservations")
      .select(`
        *,
        clients(*),
        vehicles(*, car_models(*)),
        pickup_locations:pickup_location_id(name, address, pickup_fee),
        return_locations:return_location_id(name, address, dropoff_fee)
      `)
      .eq("id", reservationId)
      .single();

    if (reservationError || !reservation) {
      throw new Error(`Reservation not found: ${reservationError?.message}`);
    }

    const client = reservation.clients;
    const vehicle = reservation.vehicles;
    const carModel = vehicle?.car_models;

    // Determine recipient email
    const targetEmail = customEmail?.to || recipientEmail || client?.email;
    if (!targetEmail) {
      throw new Error("No recipient email address available");
    }

    // Handle custom email (simple message without contract)
    if (customEmail) {
      console.log("Sending custom email to:", targetEmail);

      const customEmailHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${customEmail.subject}</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="text-align: center; padding: 20px 0; border-bottom: 2px solid #2563eb;">
    <h1 style="margin: 0; color: #2563eb; font-size: 24px;">${senderName}</h1>
  </div>

  <div style="padding: 20px 0;">
    <p>Dear ${client?.first_name || "Customer"},</p>
    <div style="white-space: pre-wrap;">${customEmail.body}</div>
  </div>

  <div style="background: #f8fafc; border-radius: 8px; padding: 15px; margin: 20px 0;">
    <p style="margin: 0; font-size: 14px; color: #64748b;">
      <strong>Reservation:</strong> ${reservation.reservation_number}<br>
      <strong>Vehicle:</strong> ${carModel?.brand || ""} ${carModel?.model || ""} (${vehicle?.license_plate || "N/A"})
    </p>
  </div>

  <div style="padding: 20px 0; border-top: 1px solid #eee; margin-top: 20px;">
    ${replyToAddr ? `
    <p style="margin: 0; color: #64748b; font-size: 14px;">
      If you have any questions, please contact us at:
      <a href="mailto:${replyToAddr}" style="color: #2563eb; text-decoration: none; font-weight: bold;">${replyToAddr}</a>
    </p>
    ` : `
    <p style="margin: 0; color: #64748b; font-size: 14px;">
      If you have any questions, please don't hesitate to contact us.
    </p>
    `}
  </div>
</body>
</html>
      `;

      const resendApiKey = Deno.env.get("RESEND_API_KEY");
      if (!resendApiKey) {
        console.log("RESEND_API_KEY not configured. Email would be sent to:", targetEmail);
        return new Response(
          JSON.stringify({
            success: true,
            message: "Email logged (RESEND_API_KEY not configured)",
            recipientEmail: targetEmail,
          }),
          { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      const resendModule = await import("https://esm.sh/resend@2.0.0");
      const Resend = resendModule.Resend;
      const resend = new Resend(resendApiKey);

      // Fetch tenant settings for email
      const tenantId = reservation.tenant_id;
      const { data: emailSettings } = await supabase
        .from("business_settings")
        .select("key, value")
        .eq("tenant_id", tenantId)
        .in("key", ["email_sender_name", "email_reply_to", "company_name", "company_email", "business_name", "business_email"]);
      
      const getEmailSetting = (key: string, defaultValue: string = "") => {
        return emailSettings?.find((s: any) => s.key === key)?.value || defaultValue;
      };
      
      const senderName = getEmailSetting("email_sender_name", getEmailSetting("business_name", getEmailSetting("company_name", "Car Rental")));
      const replyToAddr = getEmailSetting("email_reply_to", getEmailSetting("business_email", getEmailSetting("company_email")));

      const emailOptions: any = {
        from: `${senderName} <noreply@suavecars.com>`,
        to: [targetEmail],
        subject: customEmail.subject,
        html: customEmailHtml,
      };

      // Add Reply-To if configured
      if (replyToAddr) {
        emailOptions.replyTo = replyToAddr;
      }

      const { error: emailError } = await resend.emails.send(emailOptions);

      if (emailError) {
        throw new Error(`Failed to send email: ${emailError.message}`);
      }

      console.log("Custom email sent successfully to:", targetEmail);
      return new Response(
        JSON.stringify({ success: true, message: "Email sent successfully", recipientEmail: targetEmail }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Handle contract email with PDF attachment
    // Fetch contract
    let contract;
    if (contractId) {
      const { data, error } = await supabase
        .from("contracts")
        .select("*")
        .eq("id", contractId)
        .single();
      if (error || !data) {
        throw new Error(`Contract not found: ${error?.message}`);
      }
      contract = data;
    } else {
      const { data, error } = await supabase
        .from("contracts")
        .select("*")
        .eq("reservation_id", reservationId)
        .single();
      if (error || !data) {
        throw new Error(`No contract found for this reservation: ${error?.message}`);
      }
      contract = data;
    }

    // Fetch invoice
    const { data: invoice } = await supabase
      .from("invoices")
      .select("*")
      .eq("reservation_id", reservationId)
      .single();

    // Fetch reservation extras
    const { data: extrasData } = await supabase
      .from("reservation_extras")
      .select("*, rental_extras(*)")
      .eq("reservation_id", reservationId);

    const extras = extrasData || [];

    // Fetch business settings for this tenant
    const tenantId = reservation.tenant_id;
    const { data: settingsData } = await supabase
      .from("business_settings")
      .select("key, value")
      .eq("tenant_id", tenantId);

    // Fetch tenant slug for building URLs
    const { data: tenantData } = await supabase
      .from("tenants")
      .select("slug, custom_domain")
      .eq("id", tenantId)
      .single();

    const settings = settingsData || [];
    const getSetting = (key: string, defaultValue: string = "") => {
      return settings.find((s: any) => s.key === key)?.value || defaultValue;
    };

    const companyName = getSetting("email_sender_name", getSetting("business_name", getSetting("company_name", "Car Rental")));
    const companyAddress = getSetting("business_address", getSetting("company_address"));
    const companyPhone = getSetting("business_phone", getSetting("company_phone"));
    const companyEmail = getSetting("business_email", getSetting("company_email"));
    const taxRate = parseFloat(getSetting("tax_rate", "0"));
    const depositEnabled = getSetting("deposit_enabled") === "true";
    const depositAmount = depositEnabled ? parseFloat(getSetting("deposit_amount", "0")) : 0;
    const currencyCode = getSetting("currency", "EUR");
    const currencySymbols: Record<string, string> = { EUR: "€", USD: "$", XCG: "ƒ" };
    const cs = currencySymbols[currencyCode] || currencyCode + " ";
    const fmt = (amount: number) => `${cs}${amount.toFixed(2)}`;
    
    // Downpayment settings
    const downpaymentEnabled = getSetting("downpayment_enabled") === "true";
    const downpaymentBankAccount = getSetting("downpayment_bank_account");
    const downpaymentBankName = getSetting("downpayment_bank_name");
    const downpaymentBicSwift = getSetting("downpayment_bic_swift");
    const downpaymentAmount = parseFloat(getSetting("downpayment_amount", "0"));
    
    // Email settings for Reply-To functionality
    const emailSenderName = getSetting("email_sender_name", companyName);
    const emailReplyTo = getSetting("email_reply_to", companyEmail);

    // Build manage reservation URL dynamically based on tenant
    const siteUrl = Deno.env.get("SITE_URL") || getSetting("site_url", "https://id-preview--6b175862-eb6c-4965-b9a5-28f28fb3caf9.lovable.app");
    const baseUrl = tenantData?.custom_domain
      ? `https://${tenantData.custom_domain}`
      : `${siteUrl}/t/${tenantData?.slug || "unknown"}`;
    const manageReservationUrl = `${baseUrl}/manage-reservation?ref=${reservation.reservation_number}&email=${encodeURIComponent(client?.email || "")}`;

    const pickupLocation = reservation.pickup_locations;
    const returnLocation = reservation.return_locations;

    // Calculate amounts
    const pickupFee = pickupLocation?.pickup_fee || 0;
    const dropoffFee = returnLocation?.dropoff_fee || 0;
    const extrasTotal = extras.reduce((sum: number, e: any) => sum + (e.total_price || 0), 0);

    const start = new Date(reservation.start_date);
    const end = new Date(reservation.end_date);
    const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
    const rentalSubtotal = days * (reservation.daily_rate || 0);
    const subtotal = rentalSubtotal + pickupFee + dropoffFee + extrasTotal;
    const taxAmount = taxRate > 0 ? subtotal * (taxRate / 100) : 0;

    // Generate 2-page PDF (Invoice + Contract)
    console.log("Generating 2-page PDF document package...");
    const pdfBase64 = generateDocumentPackagePDF({
      invoiceNumber: invoice?.invoice_number || "PENDING",
      invoiceDate: new Date(),
      contractNumber: contract.contract_number,
      reservationNumber: reservation.reservation_number,
      client,
      vehicle,
      carModel,
      pickupLocation,
      returnLocation,
      startDate: reservation.start_date,
      endDate: reservation.end_date,
      dailyRate: reservation.daily_rate || 0,
      totalAmount: reservation.total_amount || 0,
      extras,
      pickupFee,
      dropoffFee,
      companyName,
      companyAddress,
      companyPhone,
      companyEmail,
      taxRate,
      taxAmount,
      subtotal,
      depositEnabled,
      depositAmount,
      currencySymbol: cs,
      downpaymentEnabled,
      downpaymentAmount,
      downpaymentBankName,
      downpaymentBankAccount,
      downpaymentBicSwift,
      reservationStatus: reservation.status,
    });
    console.log("PDF document package generated successfully");

    // Build email HTML
    const startDateFormatted = formatDate(reservation.start_date);
    const endDateFormatted = formatDate(reservation.end_date);

    const extrasHtml = extras.length > 0
      ? extras.map((e: any) => `
        <tr>
          <td style="padding: 8px; border-bottom: 1px solid #eee;">${e.rental_extras?.name || "Extra"} (x${e.quantity})</td>
          <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: right;">${fmt(e.total_price)}</td>
        </tr>
      `).join("")
      : "";

    const emailHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Rental Documents</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="text-align: center; padding: 20px 0; border-bottom: 2px solid #2563eb;">
    <h1 style="margin: 0; color: #2563eb; font-size: 24px;">${companyName}</h1>
  </div>

  <div style="padding: 20px 0;">
    <p>Dear ${client?.first_name || "Customer"},</p>
    <p>Thank you for your reservation! Please find your rental documents (Invoice and Contract) attached as a PDF.</p>
  </div>

  <div style="background: #f8fafc; border-radius: 8px; padding: 20px; margin: 20px 0;">
    <h2 style="margin: 0 0 15px 0; font-size: 16px; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Reference Numbers</h2>
    <table style="width: 100%;">
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Reservation #:</td>
        <td style="padding: 8px 0; font-weight: bold;">${reservation.reservation_number}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Contract #:</td>
        <td style="padding: 8px 0; font-weight: bold;">${contract.contract_number}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Invoice #:</td>
        <td style="padding: 8px 0; font-weight: bold;">${invoice?.invoice_number || "PENDING"}</td>
      </tr>
    </table>
  </div>

  <div style="background: #f8fafc; border-radius: 8px; padding: 20px; margin: 20px 0;">
    <h2 style="margin: 0 0 15px 0; font-size: 16px; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Vehicle</h2>
    <p style="margin: 0; font-size: 18px; font-weight: bold;">${carModel?.brand || ""} ${carModel?.model || ""}</p>
    <p style="margin: 5px 0 0 0; color: #64748b;">License Plate: ${vehicle?.license_plate || "N/A"}</p>
  </div>

  <div style="background: #f8fafc; border-radius: 8px; padding: 20px; margin: 20px 0;">
    <h2 style="margin: 0 0 15px 0; font-size: 16px; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Rental Period</h2>
    <table style="width: 100%;">
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Pickup:</td>
        <td style="padding: 8px 0;">${startDateFormatted}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Location:</td>
        <td style="padding: 8px 0;">${pickupLocation?.name || "Not specified"}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Return:</td>
        <td style="padding: 8px 0;">${endDateFormatted}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Location:</td>
        <td style="padding: 8px 0;">${returnLocation?.name || "Not specified"}</td>
      </tr>
    </table>
  </div>

  <div style="background: #f8fafc; border-radius: 8px; padding: 20px; margin: 20px 0;">
    <h2 style="margin: 0 0 15px 0; font-size: 16px; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Charges</h2>
    <table style="width: 100%;">
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #eee;">Daily Rate: ${fmt(reservation.daily_rate || 0)}</td>
        <td style="padding: 8px 0; border-bottom: 1px solid #eee; text-align: right;">—</td>
      </tr>
      ${extrasHtml}
      <tr>
        <td style="padding: 12px 0; font-size: 18px; font-weight: bold;">TOTAL</td>
        <td style="padding: 12px 0; font-size: 18px; font-weight: bold; text-align: right;">${fmt(reservation.total_amount || 0)}</td>
      </tr>
    </table>
  </div>

  ${depositEnabled && depositAmount > 0 ? `
  <div style="background: #dbeafe; border-radius: 8px; padding: 20px; margin: 20px 0; border-left: 4px solid #2563eb;">
    <h2 style="margin: 0 0 10px 0; font-size: 14px; color: #1e40af;">💳 Security Deposit</h2>
    <p style="margin: 0; font-size: 14px; color: #1e3a8a;">
      Please note: A refundable security deposit of <strong>${fmt(depositAmount)}</strong> will be required at pickup. This will be refunded after the vehicle is returned in good condition.
    </p>
  </div>
  ` : ""}

  ${downpaymentEnabled && downpaymentAmount > 0 && reservation.status === "pending" ? `
  <div style="background: #fef3c7; border-radius: 8px; padding: 20px; margin: 20px 0; border-left: 4px solid #f59e0b;">
    <h2 style="margin: 0 0 10px 0; font-size: 14px; color: #92400e;">🏦 Downpayment Required</h2>
    <p style="margin: 0 0 12px 0; font-size: 14px; color: #78350f;">
      A downpayment of <strong>${fmt(downpaymentAmount)}</strong> is required to confirm your reservation.
    </p>
    <table style="width: 100%; font-size: 14px; color: #78350f;">
      ${downpaymentBankName ? `<tr>
        <td style="padding: 4px 0; font-weight: bold;">Bank Name:</td>
        <td style="padding: 4px 0;">${downpaymentBankName}</td>
      </tr>` : ""}
      <tr>
        <td style="padding: 4px 0; font-weight: bold;">Bank Account:</td>
        <td style="padding: 4px 0;">${downpaymentBankAccount}</td>
      </tr>
      <tr>
        <td style="padding: 4px 0; font-weight: bold;">BIC/SWIFT:</td>
        <td style="padding: 4px 0;">${downpaymentBicSwift}</td>
      </tr>
    </table>
    <p style="margin: 12px 0 0 0; font-size: 13px; color: #92400e; font-style: italic;">
      After receiving your payment, we will confirm your reservation and send you a confirmation email.
    </p>
  </div>
  ` : ""}

    <a href="${manageReservationUrl}"
       style="display: inline-block; background: #2563eb; color: white; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-weight: bold; font-size: 14px;">
      Modify or Cancel Reservation
    </a>
  </div>

  <div style="padding: 20px 0; border-top: 1px solid #eee; margin-top: 20px;">
    ${emailReplyTo ? `
    <p style="margin: 0; color: #64748b; font-size: 14px;">
      If you have any questions about your reservation, please contact us at:
      <a href="mailto:${emailReplyTo}" style="color: #2563eb; text-decoration: none; font-weight: bold;">${emailReplyTo}</a>
    </p>
    ` : `
    <p style="margin: 0; color: #64748b; font-size: 14px;">
      If you have any questions about your reservation, please don't hesitate to contact us.
    </p>
    `}
    <p style="margin: 15px 0 0 0; color: #64748b; font-size: 14px;">
      Thank you for choosing ${companyName}!
    </p>
  </div>
</body>
</html>
    `;

    // Check if RESEND_API_KEY is configured
    const resendApiKey = Deno.env.get("RESEND_API_KEY");

    if (!resendApiKey) {
      console.log("RESEND_API_KEY not configured. Email would be sent to:", targetEmail);
      console.log("Email subject: Rental Documents - " + reservation.reservation_number);
      console.log("2-page PDF document package generated and would be attached");

      return new Response(
        JSON.stringify({
          success: true,
          message: "Email logged (RESEND_API_KEY not configured). PDF document package was generated.",
          recipientEmail: targetEmail,
          pdfGenerated: true,
        }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Import Resend dynamically
    const resendModule = await import("https://esm.sh/resend@2.0.0");
    const Resend = resendModule.Resend;
    const resend = new Resend(resendApiKey);

    console.log("Sending email with 2-page PDF attachment...");
    
    const emailOptions: any = {
      from: `${emailSenderName} <noreply@suavecars.com>`,
      to: [targetEmail],
      subject: `Rental Documents - ${reservation.reservation_number}`,
      html: emailHtml,
      attachments: [
        {
          filename: `Rental-Documents-${reservation.reservation_number}.pdf`,
          content: pdfBase64,
        },
      ],
    };

    // Add Reply-To if configured
    if (emailReplyTo) {
      emailOptions.replyTo = emailReplyTo;
    }

    const { error: emailError } = await resend.emails.send(emailOptions);

    if (emailError) {
      throw new Error(`Failed to send email: ${emailError.message}`);
    }

    console.log("Email sent successfully with 2-page PDF attachment to:", targetEmail);

    // Send admin notification email to the reply-to address
    if (emailReplyTo && emailReplyTo !== targetEmail) {
      const clientName = `${client?.first_name || ""} ${client?.last_name || ""}`.trim() || "N/A";
      const vehicleName = `${carModel?.brand || ""} ${carModel?.model || ""}`.trim();
      const startDateFormatted = formatDate(reservation.start_date);
      const endDateFormatted = formatDate(reservation.end_date);
      const days = Math.max(1, Math.ceil((new Date(reservation.end_date).getTime() - new Date(reservation.start_date).getTime()) / (1000 * 60 * 60 * 24)));

      const adminHtml = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="text-align: center; padding: 20px 0; border-bottom: 2px solid #2563eb;">
    <h1 style="margin: 0; color: #2563eb; font-size: 24px;">New Reservation</h1>
  </div>

  <div style="padding: 20px 0;">
    <p>A new reservation has been created.</p>
  </div>

  <div style="background: #f8fafc; border-radius: 8px; padding: 20px; margin: 20px 0;">
    <h2 style="margin: 0 0 15px 0; font-size: 16px; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Client</h2>
    <p style="margin: 0; font-size: 16px; font-weight: bold;">${clientName}</p>
    <p style="margin: 5px 0 0 0; color: #64748b;">Phone: ${client?.phone || "N/A"}</p>
    ${client?.email ? `<p style="margin: 5px 0 0 0; color: #64748b;">Email: ${client.email}</p>` : ""}
  </div>

  <div style="background: #f8fafc; border-radius: 8px; padding: 20px; margin: 20px 0;">
    <h2 style="margin: 0 0 15px 0; font-size: 16px; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Reservation Details</h2>
    <table style="width: 100%;">
      <tr><td style="padding: 6px 0; color: #64748b;">Reservation #:</td><td style="padding: 6px 0; font-weight: bold;">${reservation.reservation_number}</td></tr>
      <tr><td style="padding: 6px 0; color: #64748b;">Vehicle:</td><td style="padding: 6px 0;">${vehicleName} (${vehicle?.license_plate || "N/A"})</td></tr>
      <tr><td style="padding: 6px 0; color: #64748b;">Pickup:</td><td style="padding: 6px 0;">${startDateFormatted}${pickupLocation?.name ? ` — ${pickupLocation.name}` : ""}</td></tr>
      <tr><td style="padding: 6px 0; color: #64748b;">Return:</td><td style="padding: 6px 0;">${endDateFormatted}${returnLocation?.name ? ` — ${returnLocation.name}` : ""}</td></tr>
      <tr><td style="padding: 6px 0; color: #64748b;">Duration:</td><td style="padding: 6px 0;">${days} day${days > 1 ? "s" : ""}</td></tr>
      <tr><td style="padding: 6px 0; color: #64748b;">Daily Rate:</td><td style="padding: 6px 0;">${fmt(reservation.daily_rate || 0)}</td></tr>
      <tr><td style="padding: 6px 0; font-weight: bold;">Total:</td><td style="padding: 6px 0; font-weight: bold;">${fmt(reservation.total_amount || 0)}</td></tr>
    </table>
  </div>

  <div style="padding: 20px 0; border-top: 1px solid #eee; margin-top: 20px;">
    <p style="margin: 0; color: #64748b; font-size: 14px;">This is an automated notification from ${companyName}.</p>
  </div>
</body>
</html>`;

      try {
        await resend.emails.send({
          from: `${emailSenderName} <noreply@suavecars.com>`,
          to: [emailReplyTo],
          subject: `New Reservation: ${clientName} — ${reservation.reservation_number}`,
          html: adminHtml,
        });
        console.log("Admin notification sent to:", emailReplyTo);
      } catch (adminErr: any) {
        console.error("Failed to send admin notification:", adminErr.message);
        // Don't fail the whole request if admin email fails
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Email sent successfully with rental documents attached",
        recipientEmail: targetEmail,
        pdfGenerated: true,
      }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  } catch (error: any) {
    console.error("Error in send-reservation-email:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }
});
