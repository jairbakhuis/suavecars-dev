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
  displayCurrency?: string;
  emailType?: "confirmation" | "cancellation" | "modification";
  billerEmail?: string;
  generateOnly?: boolean;
  documentType?: "invoice" | "merged" | "contract" | "settlement" | "damage";
}

const DEFAULT_TERMS_AND_CONDITIONS = `Contract/Agreement

This agreement is between {customer_name} and {company_name}.

Rental Period

The rental period shall commence on {pickup_date} and end on {dropoff_date}. The Vehicle must be returned by {dropoff_date} on the agreed-upon date.

Rental Fees

The Renter agrees to pay a total of {total} for the rental period. A security deposit of {deposit_amount} is required and will be refunded upon the return of the Vehicle, provided no damage has occurred.

Condition of the Vehicle

The Vehicle ({vehicle_brand} {vehicle_model}, License Plate: {vehicle_plate}) is provided in good working condition. The Renter agrees to return the Vehicle in the same condition, subject to normal wear and tear. Any damages will be the responsibility of the Renter.

Use of the Vehicle

The Vehicle may only be used for lawful purposes and by the Renter or authorized drivers. The Renter must not use the Vehicle for towing, racing, or illegal activities.

Insurance and Liability

The Renter agrees to maintain valid insurance during the rental period. The Renter is responsible for any damage, theft, or loss not covered by insurance.

Fuel Policy

The Vehicle must be returned with the same fuel level as at the start of the rental. A refueling fee will apply if the Vehicle is not returned with the appropriate fuel level.

Return of the Vehicle

The Renter agrees to return the Vehicle on the agreed date and time. Late returns may result in additional charges.

Signatures

Customer: ____________________     Date: {current_date}

For {company_name}: ____________________     Date: {current_date}

Contract Number: {contract_number}`;

function replaceContractPlaceholders(template: string, data: {
  client: any;
  carModel: any;
  vehicle: any;
  pickupLocation: any;
  returnLocation: any;
  startDate: string;
  endDate: string;
  dailyRate: number;
  totalAmount: number;
  depositAmount: number;
  contractNumber: string;
  reservationNumber: string;
  companyName: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
  subtotal: number;
  taxAmount: number;
  extras: any[];
  currencySymbol: string;
  rentalDays: number;
  companySignatureUrl?: string;
  fuelOut?: string;
  fuelIn?: string;
  odometerOut?: number | null;
  odometerIn?: number | null;
}): string {
  const cs = data.currencySymbol || "$";
  const fmt = (amount: number) => `${cs}${amount.toFixed(2)}`;
  const clientName = `${data.client?.first_name || ""} ${data.client?.last_name || ""}`.trim() || "N/A";
  const extrasList = data.extras.map((e: any) => e.rental_extras?.name || "Extra").join(", ") || "None";

  const clientDob = data.client?.date_of_birth
    ? new Date(data.client.date_of_birth).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
    : "N/A";

  const replacements: Record<string, string> = {
    "{customer_name}": clientName,
    "{customer_phone}": data.client?.phone || "N/A",
    "{customer_email}": data.client?.email || "N/A",
    "{customer_address}": data.client?.address || "N/A",
    "{customer_license}": data.client?.driver_license_number || "N/A",
    "{customer_dob}": clientDob,
    "{company_name}": data.companyName,
    "{company_address}": data.companyAddress || "",
    "{company_phone}": data.companyPhone || "",
    "{company_email}": data.companyEmail || "",
    "{vehicle_brand}": data.carModel?.brand || "",
    "{vehicle_model}": data.carModel?.model || "",
    "{vehicle_plate}": data.vehicle?.license_plate || "N/A",
    "{vehicle_color}": data.vehicle?.color || "N/A",
    "{pickup_date}": formatDate(data.startDate),
    "{dropoff_date}": formatDate(data.endDate),
    "{pickup_location}": data.pickupLocation?.name || "Not specified",
    "{dropoff_location}": data.returnLocation?.name || "Not specified",
    "{rental_days}": data.rentalDays.toString(),
    "{daily_rate}": fmt(data.dailyRate),
    "{subtotal}": fmt(data.subtotal),
    "{tax_amount}": fmt(data.taxAmount),
    "{total}": fmt(data.totalAmount),
    "{deposit_amount}": fmt(data.depositAmount),
    "{extras_list}": extrasList,
    "{contract_number}": data.contractNumber,
    "{reservation_number}": data.reservationNumber,
    "{current_date}": new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
    "{company_signature}": data.companySignatureUrl ? `__COMPANY_SIG_IMG__${data.companySignatureUrl}__END_SIG__` : "",
    "{fuel_out}": data.fuelOut || "—",
    "{fuel_in}": data.fuelIn || "—",
    "{odometer_out}": data.odometerOut != null ? String(data.odometerOut) : "—",
    "{odometer_in}": data.odometerIn != null ? String(data.odometerIn) : "—",
  };

  let result = template;
  for (const [key, value] of Object.entries(replacements)) {
    result = result.replace(new RegExp(key.replace(/[{}]/g, "\\$&"), "g"), value);
  }
  return result;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  // Use UTC methods to display times as stored (UTC-intended local times)
  const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const month = months[d.getUTCMonth()];
  const day = d.getUTCDate();
  const year = d.getUTCFullYear();
  const hours = String(d.getUTCHours()).padStart(2, "0");
  const minutes = String(d.getUTCMinutes()).padStart(2, "0");
  return `${month} ${day}, ${year} at ${hours}:${minutes}`;
}

function formatDateOnly(dateStr: string): string {
  const d = new Date(dateStr);
  const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const month = months[d.getUTCMonth()];
  const day = d.getUTCDate();
  const year = d.getUTCFullYear();
  return `${month} ${day}, ${year}`;
}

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

function addLogoToDoc(doc: any, logoBase64: string, x: number, y: number, maxHeight: number = 18, maxWidth: number = 50): number {
  try {
    const format = logoBase64.includes("image/png") ? "PNG" : "JPEG";
    // Get image dimensions to preserve aspect ratio
    const imgProps = doc.getImageProperties(logoBase64);
    const aspectRatio = imgProps.width / imgProps.height;
    let renderWidth = maxWidth;
    let renderHeight = renderWidth / aspectRatio;
    // If height exceeds max, scale down by height instead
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

// =====================
// Generate Invoice PDF (standalone) — revamped neutral layout
// =====================
function generateInvoicePDF(data: {
  invoiceNumber: string;
  invoiceDate: Date;
  contractNumber: string;
  reservationNumber: string;
  client: any;
  vehicle: any;
  carModel: any;
  pickupLocation: any;
  returnLocation: any;
  pickupLocationDetails?: string;
  returnLocationDetails?: string;
  startDate: string;
  endDate: string;
  dailyRate: number;
  totalAmount: number;
  extras: any[];
  pickupFee: number;
  dropoffFee: number;
  companyName: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
  companyKvk?: string;
  companyCrib?: string;
  taxRate: number;
  ratesIncludeTax?: boolean;
  taxAmount: number;
  subtotal: number;
  depositEnabled: boolean;
  depositAmount: number;
  currencySymbol: string;
  downpaymentEnabled: boolean;
  downpaymentAmount: number;
  downpaymentBankName?: string;
  downpaymentBankAccount?: string;
  downpaymentBankHolder?: string;
  downpaymentBicSwift?: string;
  reservationStatus?: string;
  paymentStatus?: string;
  amountPaid?: number;
  grossSubtotal: number;
  discountAmount: number;
  logoBase64?: string | null;
  dualCurrencySymbol?: string;
  dualCurrencyRate?: number;
  hasSeparateBiller?: boolean;
  billerName?: string;
  billerEmail?: string;
  billerAddress?: string;
}): string {
  const cs = data.currencySymbol || "$";
  const fmt = (amount: number) => `${cs}${amount.toFixed(2)}`;
  const fmtDual = data.dualCurrencySymbol && data.dualCurrencyRate
    ? (amount: number) => `${data.dualCurrencySymbol}${(amount * data.dualCurrencyRate!).toFixed(2)}`
    : null;
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;

  const start = new Date(data.startDate);
  const end = new Date(data.endDate);
  const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
  const rentalSubtotal = days * data.dailyRate;

  let y = margin;

  // Color constants — neutral palette
  const BLACK: [number, number, number] = [33, 33, 33];
  const DARK_GRAY: [number, number, number] = [68, 68, 68];
  const MID_GRAY: [number, number, number] = [120, 120, 120];
  const LIGHT_GRAY: [number, number, number] = [200, 200, 200];
  const TABLE_HEADER_BG: [number, number, number] = [240, 240, 240];
  const ROW_ALT_BG: [number, number, number] = [248, 248, 248];

  const checkPageBreak = (requiredHeight: number) => {
    if (y + requiredHeight > pageHeight - 20) {
      doc.addPage();
      y = margin;
    }
  };

  const drawLine = (yPos: number, weight = 0.3) => {
    doc.setDrawColor(...LIGHT_GRAY);
    doc.setLineWidth(weight);
    doc.line(margin, yPos, pageWidth - margin, yPos);
  };

  // ── HEADER ──────────────────────────────────────────────────
  const headerStartY = y;
  let logoRenderedHeight = 0;
  if (data.logoBase64) {
    logoRenderedHeight = addLogoToDoc(doc, data.logoBase64, margin, y, 15, 40);
  }

  // Company info block (right-aligned)
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BLACK);
  doc.text(data.companyName, pageWidth - margin, headerStartY + 2, { align: "right" });
  let companyY = headerStartY + 7;
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...MID_GRAY);

  if (data.companyAddress) {
    doc.text(data.companyAddress, pageWidth - margin, companyY, { align: "right" });
    companyY += 3.5;
  }
  const contactParts: string[] = [];
  if (data.companyPhone) contactParts.push(`Tel: ${data.companyPhone}`);
  if (data.companyEmail) contactParts.push(data.companyEmail);
  if (contactParts.length > 0) {
    doc.text(contactParts.join(" | "), pageWidth - margin, companyY, { align: "right" });
    companyY += 3.5;
  }
  const regParts: string[] = [];
  if (data.companyKvk) regParts.push(`KVK: ${data.companyKvk}`);
  if (data.companyCrib) regParts.push(`CRIB: ${data.companyCrib}`);
  if (regParts.length > 0) {
    doc.text(regParts.join(" | "), pageWidth - margin, companyY, { align: "right" });
    companyY += 3.5;
  }

  y = Math.max(companyY, headerStartY + logoRenderedHeight + 2) + 4;

  // Thick separator
  doc.setDrawColor(...BLACK);
  doc.setLineWidth(0.8);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // ── TITLE + INVOICE INFO ───────────────────────────────────
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BLACK);
  doc.text("RENTAL INVOICE", margin, y);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...DARK_GRAY);
  doc.text(`Invoice #: ${data.invoiceNumber}`, pageWidth - margin, y - 4, { align: "right" });
  doc.text(`Date: ${formatDate(data.invoiceDate.toISOString())}`, pageWidth - margin, y + 1, { align: "right" });
  y += 10;

  drawLine(y, 0.4);
  y += 8;

  const halfWidth = contentWidth / 2;

  // Helper for section headings
  const sectionHeading = (title: string) => {
    checkPageBreak(20);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...BLACK);
    doc.text(title, margin, y);
    y += 1.5;
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(0.4);
    doc.line(margin, y, margin + 50, y);
    y += 5;
  };

  // Helper for key-value info row
  const infoRow = (label: string, value: string, xOffset = 0, maxValueWidth?: number) => {
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...MID_GRAY);
    doc.text(label, margin + xOffset, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    let displayValue = value;
    if (maxValueWidth) {
      while (doc.getTextWidth(displayValue) > maxValueWidth && displayValue.length > 3) {
        displayValue = displayValue.slice(0, -4) + '…';
      }
    }
    doc.text(displayValue, margin + xOffset + 42, y);
  };

  const infoRowRight = (label: string, value: string, maxValueWidth?: number) => {
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...MID_GRAY);
    doc.text(label, margin + halfWidth, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    let displayValue = value;
    if (maxValueWidth) {
      while (doc.getTextWidth(displayValue) > maxValueWidth && displayValue.length > 3) {
        displayValue = displayValue.slice(0, -4) + '…';
      }
    }
    doc.text(displayValue, margin + halfWidth + 42, y);
  };

  // Max width available for a value before it would collide with the next column / page edge
  const leftValueMaxWidth = halfWidth - 42 - 4; // 4mm gutter before the right column label
  const rightValueMaxWidth = contentWidth - halfWidth - 42;

  // ── RESERVATION SUMMARY ────────────────────────────────────
  sectionHeading("RESERVATION SUMMARY");
  const pickupLocBase = data.pickupLocation?.name || "—";
  const dropoffLocBase = data.returnLocation?.name || pickupLocBase;
  const pickupSelf = data.pickupLocation?.is_self_pickup;
  const dropoffSelf = data.returnLocation?.is_self_pickup;
  const pickupLocName = [pickupLocBase, data.pickupLocationDetails ? `/ ${data.pickupLocationDetails}` : '', pickupSelf ? '(Self Pickup)' : ''].filter(Boolean).join(' ');
  const dropoffLocName = [dropoffLocBase, data.returnLocationDetails ? `/ ${data.returnLocationDetails}` : '', dropoffSelf ? '(Self Pickup)' : ''].filter(Boolean).join(' ');
  const startDateFmt = formatDate(data.startDate);
  const endDateFmt = formatDate(data.endDate);

  infoRow("Pickup Location:", pickupLocName, 0, leftValueMaxWidth);
  infoRowRight("Start Date:", startDateFmt, rightValueMaxWidth);
  y += 5;
  infoRow("Dropoff Location:", dropoffLocName, 0, leftValueMaxWidth);
  infoRowRight("End Date:", endDateFmt, rightValueMaxWidth);
  y += 5;
  infoRow("Reservation #:", data.reservationNumber);
  infoRowRight("Contract #:", data.contractNumber);
  y += 8;

  // ── VEHICLE INFORMATION ────────────────────────────────────
  sectionHeading("VEHICLE INFORMATION");
  const licensePlate = data.vehicle?.license_plate || "—";
  const brandModel = data.carModel ? `${data.carModel.brand} ${data.carModel.model}`.trim() : "—";
  infoRow("Unit / License Nr.:", licensePlate, 0, leftValueMaxWidth);
  infoRowRight("Brand & Model:", brandModel, rightValueMaxWidth);
  y += 8;

  // ── RENTER INFORMATION ─────────────────────────────────────
  if (data.client) {
    sectionHeading("RENTER INFORMATION");
    const clientName = `${data.client.first_name || ""} ${data.client.last_name || ""}`.trim() || "N/A";

    infoRow("Name:", clientName, 0, leftValueMaxWidth);
    if (data.client.driver_license_number) {
      infoRowRight("Driver's License Nr.:", data.client.driver_license_number, rightValueMaxWidth);
    }
    y += 5;

    if (data.client.date_of_birth) {
      infoRow("Date of Birth:", formatDateOnly(data.client.date_of_birth), 0, leftValueMaxWidth);
    }
    if (data.client.email) {
      infoRowRight("Email:", data.client.email, rightValueMaxWidth);
    }
    y += 5;

    if (data.client.phone) {
      infoRow("Phone:", data.client.phone, 0, leftValueMaxWidth);
    }
    const addressParts = [data.client.address, data.client.city, data.client.country].filter(Boolean);
    if (addressParts.length > 0) {
      infoRowRight("Address:", addressParts.join(", "));
    }
    y += 10;
  }

  // ── BILLER INFORMATION (below renter) ─────────────────────
  if (data.hasSeparateBiller && data.billerName) {
    sectionHeading("BILLER INFORMATION");
    infoRow("Company / Name:", data.billerName);
    if (data.billerEmail) {
      infoRowRight("Email:", data.billerEmail);
    }
    y += 5;
    if (data.billerAddress) {
      infoRow("Address:", data.billerAddress);
    }
    y += 10;
  }

  // ── CHARGES TABLE ──────────────────────────────────────────
  sectionHeading("CHARGES");

  const col1X = margin;
  const col2X = margin + contentWidth * 0.55;
  const col3X = margin + contentWidth * 0.68;
  const col4X = pageWidth - margin;

  // Table header
  doc.setFillColor(...TABLE_HEADER_BG);
  doc.rect(margin, y - 4, contentWidth, 8, "F");
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...DARK_GRAY);
  doc.text("Description", col1X + 3, y);
  doc.text("QTY", col2X, y, { align: "center" });
  doc.text("Unit Price", col3X, y, { align: "center" });
  doc.text("Amount", col4X - 3, y, { align: "right" });
  y += 7;

  // Tax-inclusive display mode
  const showInclusiveBreakdown = data.ratesIncludeTax && data.taxRate > 0;

  // Helper: extract tax from inclusive amount (server-side equivalent of extractTaxFromInclusive)
  const extractTaxServer = (inclusiveAmount: number, taxRate: number) => {
    if (taxRate <= 0 || inclusiveAmount === 0) return { exTax: inclusiveAmount, tax: 0, total: inclusiveAmount };
    const tax = inclusiveAmount - inclusiveAmount / (1 + taxRate / 100);
    const taxRounded = Math.round(tax * 100) / 100;
    const exTax = Math.round((inclusiveAmount - taxRounded) * 100) / 100;
    return { exTax, tax: taxRounded, total: inclusiveAmount };
  };

  const getExTaxAmount = (amount: number) => {
    if (!showInclusiveBreakdown) return amount;
    return extractTaxServer(amount, data.taxRate).exTax;
  };

  // Build line items
  let rowIndex = 0;
  const drawRow = (desc: string, qty: number, unitPrice: number, total: number) => {
    checkPageBreak(7);
    if (rowIndex % 2 === 1) {
      doc.setFillColor(...ROW_ALT_BG);
      doc.rect(margin, y - 3.5, contentWidth, 6, "F");
    }
    // Always show gross (tax-inclusive) amounts — no per-line extraction
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    doc.text(desc, col1X + 3, y);
    doc.text(String(qty), col2X, y, { align: "center" });
    doc.text(fmt(unitPrice), col3X, y, { align: "center" });
    doc.text(fmt(total), col4X - 3, y, { align: "right" });
    y += 6;
    rowIndex++;
  };

  // Rental line
  drawRow(`Daily Car Rental Rate`, days, data.dailyRate, rentalSubtotal);

  // Extras
  if (data.extras && data.extras.length > 0) {
    for (const extra of data.extras) {
      const unitPrice = extra.unit_price || 0;
      const totalPrice = extra.total_price || 0;
      const effectiveQty = unitPrice > 0 ? Math.round(totalPrice / unitPrice) : (extra.quantity || 1);
      drawRow(extra.rental_extras?.name || "Extra", effectiveQty, unitPrice, totalPrice);
    }
  }

  // Fees
  if (data.pickupFee > 0) {
    drawRow(`Pickup Fee (${data.pickupLocation?.name || "Location"})`, 1, data.pickupFee, data.pickupFee);
  }
  if (data.dropoffFee > 0) {
    drawRow(`Drop-off Fee (${data.returnLocation?.name || "Location"})`, 1, data.dropoffFee, data.dropoffFee);
  }

  // Thin line before totals
  y += 2;
  drawLine(y, 0.3);
  y += 6;

  // ── TOTALS ─────────────────────────────────────────────────
  const totalsLabelX = col3X - 10;

  if (showInclusiveBreakdown) {
    // Inclusive mode: Subtotal → Total → Tax (informational)
    const fallbackInclusive = extractTaxServer(data.totalAmount, data.taxRate);
    const taxDisplay = data.taxAmount > 0 ? data.taxAmount : fallbackInclusive.tax;

    // Subtotal (gross sum of line items, before discount)
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...DARK_GRAY);
    doc.text("Subtotal", totalsLabelX, y, { align: "right" });
    doc.setTextColor(...BLACK);
    doc.text(fmt(data.grossSubtotal), col4X - 3, y, { align: "right" });
    y += 6;

    // Discount
    if (data.discountAmount > 0) {
      doc.setTextColor(22, 101, 52);
      doc.text("Discount", totalsLabelX, y, { align: "right" });
      doc.text(`-${fmt(data.discountAmount)}`, col4X - 3, y, { align: "right" });
      y += 6;
      doc.setTextColor(...DARK_GRAY);
    }

    // TOTAL — bold line + larger text
    y += 1;
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(0.6);
    doc.line(totalsLabelX - 30, y, pageWidth - margin, y);
    y += 7;

    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...BLACK);
    doc.text("TOTAL", totalsLabelX, y, { align: "right" });
    doc.text(fmt(data.totalAmount), col4X - 3, y, { align: "right" });
    if (fmtDual) {
      y += 5;
      doc.setFontSize(8.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...MID_GRAY);
      doc.text(`(${fmtDual(data.totalAmount)})`, col4X - 3, y, { align: "right" });
    }
    y += 5;

    // Tax informational line (below total)
    doc.setFontSize(8);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(...MID_GRAY);
    const taxDualStr = fmtDual ? ` (${fmtDual(taxDisplay)})` : "";
    doc.text(`Incl. ${fmt(taxDisplay)}${taxDualStr} tax (${data.taxRate}%)`, totalsLabelX, y, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    y += 10;
  } else {
    // Exclusive mode (original logic)
    // Subtotal (before discount)
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...DARK_GRAY);
    doc.text("Subtotal", totalsLabelX, y, { align: "right" });
    doc.setTextColor(...BLACK);
    doc.text(fmt(data.discountAmount > 0 ? data.grossSubtotal : data.grossSubtotal), col4X - 3, y, { align: "right" });
    y += 6;

    // Discount
    if (data.discountAmount > 0) {
      doc.setTextColor(22, 101, 52);
      doc.text("Discount", totalsLabelX, y, { align: "right" });
      doc.text(`-${fmt(data.discountAmount)}`, col4X - 3, y, { align: "right" });
      y += 6;
      doc.setTextColor(...DARK_GRAY);
    }

    // Tax — only show as additive line when exclusive
    if (!data.ratesIncludeTax && data.taxRate > 0 && data.taxAmount > 0) {
      doc.setTextColor(...DARK_GRAY);
      doc.text(`Tax (${data.taxRate}%)`, totalsLabelX, y, { align: "right" });
      doc.setTextColor(...BLACK);
      doc.text(fmt(data.taxAmount), col4X - 3, y, { align: "right" });
      y += 6;
    }

    // TOTAL DUE — bold line + larger text
    y += 1;
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(0.6);
    doc.line(totalsLabelX - 30, y, pageWidth - margin, y);
    y += 7;

    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...BLACK);
    doc.text("TOTAL DUE", totalsLabelX, y, { align: "right" });
    doc.text(fmt(data.totalAmount), col4X - 3, y, { align: "right" });
    if (fmtDual) {
      y += 5;
      doc.setFontSize(8.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...MID_GRAY);
      doc.text(`(${fmtDual(data.totalAmount)})`, col4X - 3, y, { align: "right" });
    }
    y += 10;
  }

  // Payment status
  const paidAmount = data.amountPaid || 0;
  if (data.paymentStatus === "paid") {
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(22, 101, 52);
    doc.text("✓ PAID IN FULL", totalsLabelX, y, { align: "right" });
    y += 8;
  } else if (paidAmount > 0) {
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(34, 139, 34);
    doc.text("Amount Paid:", totalsLabelX, y, { align: "right" });
    doc.text(fmt(paidAmount), col4X - 3, y, { align: "right" });
    y += 6;

    const remaining = Math.max(0, data.totalAmount - paidAmount);
    if (remaining > 0) {
      doc.setTextColor(180, 40, 40);
      doc.setFont("helvetica", "bold");
      doc.text("Balance Due:", totalsLabelX, y, { align: "right" });
      doc.text(fmt(remaining), col4X - 3, y, { align: "right" });
      y += 6;
    }
  }

  // (Tax-inclusive breakdown is now shown in the totals section above)

  // Security deposit note
  if (data.depositEnabled && data.depositAmount > 0) {
    y += 4;
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MID_GRAY);
    doc.text(`Security Deposit (refundable): ${fmt(data.depositAmount)}`, totalsLabelX - 20, y, { align: "right" });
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
    if (data.downpaymentBankName) { doc.text(`Bank Name: ${data.downpaymentBankName}`, margin + 5, y); y += 5; }
    if (data.downpaymentBankAccount) { doc.text(`Bank Account: ${data.downpaymentBankAccount}`, margin + 5, y); y += 5; }
    if (data.downpaymentBicSwift) { doc.text(`BIC/SWIFT: ${data.downpaymentBicSwift}`, margin + 5, y); y += 5; }
    y += 4;
  }

  // ── BANK DETAILS FOOTER ─────────────────────────────────────
  const hasBankDetails = data.downpaymentBankName || data.downpaymentBankAccount || data.downpaymentBankHolder || data.downpaymentBicSwift;
  if (hasBankDetails) {
    y += 8;
    const bankParts: string[] = [];
    if (data.downpaymentBankName) bankParts.push(`Bank: ${data.downpaymentBankName}`);
    if (data.downpaymentBankAccount) bankParts.push(`Account: ${data.downpaymentBankAccount}`);
    if (data.downpaymentBankHolder) bankParts.push(`Holder: ${data.downpaymentBankHolder}`);
    if (data.downpaymentBicSwift) bankParts.push(`BIC/SWIFT: ${data.downpaymentBicSwift}`);
    checkPageBreak(16);
    drawLine(y, 0.3);
    y += 5;
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...DARK_GRAY);
    doc.text("BANK DETAILS", margin, y);
    y += 4;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MID_GRAY);
    doc.text(bankParts.join("  |  "), margin, y);
    y += 6;
  }

  // ── FOOTER ─────────────────────────────────────────────────
  y += hasBankDetails ? 4 : 14;
  checkPageBreak(12);
  drawLine(y, 0.3);
  y += 6;
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...MID_GRAY);
  doc.text(
    `Thank you for choosing ${data.companyName}. Please retain this invoice for your records.`,
    pageWidth / 2,
    y,
    { align: "center" }
  );

  return doc.output("datauristring").split(",")[1];
}

// =====================
// HTML-to-PDF renderer for contract templates (edge function version)
// =====================
function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"');
}

async function renderHtmlContractToPdf(
  pdf: jsPDF,
  html: string,
  margin: number,
  contentWidth: number,
  startY: number,
  pageHeight: number
): Promise<number> {
  let y = startY;

  const checkPageBreak = (needed: number) => {
    if (y + needed > pageHeight - margin) {
      pdf.addPage();
      y = margin;
    }
  };

  // Remove <ul>/<ol> wrappers but keep <li>
  let normalized = html
    .replace(/<\/?(ul|ol)[^>]*>/gi, "")
    .replace(/\n/g, "");

  // Split into block-level elements
  const blockRegex = /<(h[1-3]|p|li)([^>]*)>([\s\S]*?)<\/\1>/gi;
  const blocks: Array<{ tag: string; content: string }> = [];
  let match;

  while ((match = blockRegex.exec(normalized)) !== null) {
    blocks.push({ tag: match[1].toLowerCase(), content: match[3] });
  }

  // If no blocks found, fall back to plain text
  if (blocks.length === 0) {
    const plainText = stripHtml(html);
    const lines = pdf.splitTextToSize(plainText, contentWidth);
    for (const line of lines) {
      checkPageBreak(5);
      pdf.text(line, margin, y);
      y += 5;
    }
    return y;
  }

  const isOrderedList = /<ol[\s>]/i.test(html);
  let listCounter = 0;

  for (const block of blocks) {
    const plainText = stripHtml(block.content).trim();
    if (!plainText && block.tag !== "li") {
      y += 3;
      continue;
    }

    const isBold = /<(strong|b)>/i.test(block.content);
    const isItalic = /<(em|i)>/i.test(block.content);

    switch (block.tag) {
      case "h1":
        checkPageBreak(10);
        y += 6;
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(14);
        pdf.text(plainText, margin, y);
        y += 8;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(10);
        break;

      case "h2":
        checkPageBreak(8);
        y += 5;
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(12);
        pdf.text(plainText, margin, y);
        y += 7;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(10);
        break;

      case "h3":
        checkPageBreak(7);
        y += 4;
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(11);
        pdf.text(plainText, margin, y);
        y += 6;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(10);
        break;

      case "li":
        checkPageBreak(6);
        listCounter++;
        const bullet = isOrderedList ? `${listCounter}. ` : "• ";
        const liIndent = margin + 5;
        const liWidth = contentWidth - 5;
        pdf.setFontSize(10);
        if (isBold) pdf.setFont("helvetica", "bold");
        else pdf.setFont("helvetica", "normal");
        const liWrapped = pdf.splitTextToSize(bullet + plainText, liWidth);
        for (const line of liWrapped) {
          checkPageBreak(5);
          pdf.text(line, liIndent, y);
          y += 5;
        }
        pdf.setFont("helvetica", "normal");
        break;

      default: // p
        checkPageBreak(6);
        pdf.setFontSize(10);
        
        // Check for signature image marker
        if (plainText.includes("__COMPANY_SIG_IMG__")) {
          const sigMatch = block.content.match(/__COMPANY_SIG_IMG__(.*?)__END_SIG__/);
          if (sigMatch) {
            const sigUrl = sigMatch[1];
            const textBefore = plainText.split("__COMPANY_SIG_IMG__")[0].trim();
            if (textBefore) {
              pdf.setFont("helvetica", "normal");
              const bLines = pdf.splitTextToSize(textBefore, contentWidth);
              for (const line of bLines) { checkPageBreak(5); pdf.text(line, margin, y); y += 5; }
            }
            // Embed signature image
            try {
              const sigBase64 = await loadLogoAsBase64(sigUrl);
              if (sigBase64) {
                checkPageBreak(17);
                const format = sigBase64.includes("image/png") ? "PNG" : "JPEG";
                try {
                  const imgProps = pdf.getImageProperties(sigBase64);
                  const ar = imgProps.width / imgProps.height;
                  let rw = 40, rh = rw / ar;
                  if (rh > 15) { rh = 15; rw = rh * ar; }
                  pdf.addImage(sigBase64, format, margin, y, rw, rh);
                  y += rh + 2;
                } catch {
                  pdf.addImage(sigBase64, format, margin, y, 40, 15);
                  y += 17;
                }
              }
            } catch (e) {
              console.error("Failed to load signature:", e);
            }
            const afterParts = plainText.split("__END_SIG__");
            const textAfter = afterParts.length > 1 ? afterParts[afterParts.length - 1].trim() : "";
            if (textAfter) {
              pdf.setFont("helvetica", "normal");
              const aLines = pdf.splitTextToSize(textAfter, contentWidth);
              for (const line of aLines) { checkPageBreak(5); pdf.text(line, margin, y); y += 5; }
              y += 1;
            }
            break;
          }
        }
        
        if (isBold && isItalic) pdf.setFont("helvetica", "bolditalic");
        else if (isBold) pdf.setFont("helvetica", "bold");
        else if (isItalic) pdf.setFont("helvetica", "italic");
        else pdf.setFont("helvetica", "normal");
        
        const pWrapped = pdf.splitTextToSize(plainText, contentWidth);
        for (const line of pWrapped) {
          checkPageBreak(5);
          pdf.text(line, margin, y);
          y += 5;
        }
        y += 1;
        pdf.setFont("helvetica", "normal");
        break;
    }
  }

  return y;
}

// =====================
// Generate Contract PDF (standalone, using dynamic template)
// =====================
async function generateContractPDF(data: {
  contractNumber: string;
  reservationNumber: string;
  companyName: string;
  contractTemplateText: string;
  logoBase64?: string | null;
}): Promise<string> {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  const contentWidth = pageWidth - margin * 2;

  let y = margin;

  const checkPageBreak = (requiredHeight: number) => {
    if (y + requiredHeight > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  // Add logo
  if (data.logoBase64) {
    const logoHeight = addLogoToDoc(doc, data.logoBase64, margin, y, 15, 40);
    if (logoHeight > 0) {
      y += logoHeight + 6;
    }
  }

  // Header
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("VEHICLE RENTAL AGREEMENT", pageWidth / 2, y, { align: "center" });
  y += 8;

  // Line under header
  doc.setDrawColor(51, 51, 51);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  // Contract & reservation info
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 102, 102);
  doc.text(`Contract: ${data.contractNumber}`, margin, y);
  doc.text(`Reservation: ${data.reservationNumber}`, pageWidth - margin, y, { align: "right" });
  y += 10;

  // Render the contract template text (HTML-aware)
  const contractText = data.contractTemplateText || "";
  
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(51, 51, 51);

  // Check if the template contains HTML tags
  if (/<[a-z][\s\S]*>/i.test(contractText)) {
    // HTML-aware rendering
    y = await renderHtmlContractToPdf(doc, contractText, margin, contentWidth, y, pageHeight);
  } else {
    // Plain text fallback
    const paragraphs = contractText.split("\n");
    for (const paragraph of paragraphs) {
      const trimmed = paragraph.trim();
      if (trimmed === "") { y += 4; continue; }
      
      const isHeading = trimmed === trimmed.toUpperCase() && trimmed.length > 2 && trimmed.length < 60;
      if (isHeading) {
        if (y + 14 > pageHeight - margin) { doc.addPage(); y = margin; }
        y += 4;
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text(trimmed, margin, y);
        y += 8;
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
      } else if (trimmed.includes("__COMPANY_SIG_IMG__")) {
        // Handle signature marker in plain text mode
        const sigMatch = trimmed.match(/__COMPANY_SIG_IMG__(.*?)__END_SIG__/);
        if (sigMatch) {
          const sigUrl = sigMatch[1];
          const textBefore = trimmed.split("__COMPANY_SIG_IMG__")[0].trim();
          if (textBefore) {
            const bLines = doc.splitTextToSize(textBefore, contentWidth);
            if (y + bLines.length * 5 > pageHeight - margin) { doc.addPage(); y = margin; }
            doc.text(bLines, margin, y);
            y += bLines.length * 5;
          }
          try {
            const sigBase64 = await loadLogoAsBase64(sigUrl);
            if (sigBase64) {
              if (y + 17 > pageHeight - margin) { doc.addPage(); y = margin; }
              const format = sigBase64.includes("image/png") ? "PNG" : "JPEG";
              try {
                const imgProps = doc.getImageProperties(sigBase64);
                const ar = imgProps.width / imgProps.height;
                let rw = 40, rh = rw / ar;
                if (rh > 15) { rh = 15; rw = rh * ar; }
                doc.addImage(sigBase64, format, margin, y, rw, rh);
                y += rh + 2;
              } catch {
                doc.addImage(sigBase64, format, margin, y, 40, 15);
                y += 17;
              }
            }
          } catch (e) { console.error("Failed to load signature:", e); }
          const afterParts = trimmed.split("__END_SIG__");
          const textAfter = afterParts.length > 1 ? afterParts[afterParts.length - 1].trim() : "";
          if (textAfter) {
            const aLines = doc.splitTextToSize(textAfter, contentWidth);
            if (y + aLines.length * 5 > pageHeight - margin) { doc.addPage(); y = margin; }
            doc.text(aLines, margin, y);
            y += aLines.length * 5 + 2;
          }
        }
      } else {
        const lines = doc.splitTextToSize(trimmed, contentWidth);
        const blockHeight = lines.length * 5;
        if (y + blockHeight > pageHeight - margin) { doc.addPage(); y = margin; }
        doc.text(lines, margin, y);
        y += blockHeight + 2;
      }
    }
  }

  return doc.output("datauristring").split(",")[1];
}

// =====================
// Generate Merged PDF (Invoice + Contract in one document)
// =====================
async function generateMergedPDF(invoiceData: Parameters<typeof generateInvoicePDF>[0], contractData: Parameters<typeof generateContractPDF>[0]): Promise<string> {
  // Generate invoice PDF first (returns base64 but we need the doc)
  // We'll generate both and combine by creating the invoice then appending contract pages
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;

  // ── Re-use invoice rendering logic ──
  const cs = invoiceData.currencySymbol || "$";
  const fmt = (amount: number) => `${cs}${amount.toFixed(2)}`;
  const fmtDual = invoiceData.dualCurrencySymbol && invoiceData.dualCurrencyRate
    ? (amount: number) => `${invoiceData.dualCurrencySymbol}${(amount * invoiceData.dualCurrencyRate!).toFixed(2)}`
    : null;

  const start = new Date(invoiceData.startDate);
  const end = new Date(invoiceData.endDate);
  const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
  const rentalSubtotal = days * invoiceData.dailyRate;

  let y = margin;

  const BLACK: [number, number, number] = [33, 33, 33];
  const DARK_GRAY: [number, number, number] = [68, 68, 68];
  const MID_GRAY: [number, number, number] = [120, 120, 120];
  const LIGHT_GRAY: [number, number, number] = [200, 200, 200];
  const TABLE_HEADER_BG: [number, number, number] = [240, 240, 240];
  const ROW_ALT_BG: [number, number, number] = [248, 248, 248];

  const checkPageBreak = (requiredHeight: number) => {
    if (y + requiredHeight > pageHeight - 20) {
      doc.addPage();
      y = margin;
    }
  };

  const drawLine = (yPos: number, weight = 0.3) => {
    doc.setDrawColor(...LIGHT_GRAY);
    doc.setLineWidth(weight);
    doc.line(margin, yPos, pageWidth - margin, yPos);
  };

  // ── HEADER ──
  const headerStartY = y;
  let logoRenderedHeight = 0;
  if (invoiceData.logoBase64) {
    logoRenderedHeight = addLogoToDoc(doc, invoiceData.logoBase64, margin, y, 15, 40);
  }

  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BLACK);
  doc.text(invoiceData.companyName, pageWidth - margin, headerStartY + 2, { align: "right" });
  let companyY = headerStartY + 7;
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...MID_GRAY);
  if (invoiceData.companyAddress) { doc.text(invoiceData.companyAddress, pageWidth - margin, companyY, { align: "right" }); companyY += 3.5; }
  const contactParts: string[] = [];
  if (invoiceData.companyPhone) contactParts.push(`Tel: ${invoiceData.companyPhone}`);
  if (invoiceData.companyEmail) contactParts.push(invoiceData.companyEmail);
  if (contactParts.length > 0) { doc.text(contactParts.join(" | "), pageWidth - margin, companyY, { align: "right" }); companyY += 3.5; }
  const regParts: string[] = [];
  if (invoiceData.companyKvk) regParts.push(`KVK: ${invoiceData.companyKvk}`);
  if (invoiceData.companyCrib) regParts.push(`CRIB: ${invoiceData.companyCrib}`);
  if (regParts.length > 0) { doc.text(regParts.join(" | "), pageWidth - margin, companyY, { align: "right" }); companyY += 3.5; }

  y = Math.max(companyY, headerStartY + logoRenderedHeight + 2) + 4;
  doc.setDrawColor(...BLACK);
  doc.setLineWidth(0.8);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // ── TITLE ──
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BLACK);
  doc.text("RENTAL INVOICE", margin, y);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...DARK_GRAY);
  doc.text(`Invoice #: ${invoiceData.invoiceNumber}`, pageWidth - margin, y - 4, { align: "right" });
  doc.text(`Date: ${formatDate(invoiceData.invoiceDate.toISOString())}`, pageWidth - margin, y + 1, { align: "right" });
  y += 10;
  drawLine(y, 0.4);
  y += 8;

  const halfWidth = contentWidth / 2;

  const sectionHeading = (title: string) => {
    checkPageBreak(20);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...BLACK);
    doc.text(title, margin, y);
    y += 1.5;
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(0.4);
    doc.line(margin, y, margin + 50, y);
    y += 5;
  };

  const infoRow = (label: string, value: string, xOffset = 0, maxValueWidth?: number) => {
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...MID_GRAY);
    doc.text(label, margin + xOffset, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    let displayValue = value;
    if (maxValueWidth) {
      while (doc.getTextWidth(displayValue) > maxValueWidth && displayValue.length > 3) {
        displayValue = displayValue.slice(0, -4) + '…';
      }
    }
    doc.text(displayValue, margin + xOffset + 42, y);
  };

  const infoRowRight = (label: string, value: string, maxValueWidth?: number) => {
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...MID_GRAY);
    doc.text(label, margin + halfWidth, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    let displayValue = value;
    if (maxValueWidth) {
      while (doc.getTextWidth(displayValue) > maxValueWidth && displayValue.length > 3) {
        displayValue = displayValue.slice(0, -4) + '…';
      }
    }
    doc.text(displayValue, margin + halfWidth + 42, y);
  };

  const leftValueMaxWidth = halfWidth - 42 - 4;
  const rightValueMaxWidth = contentWidth - halfWidth - 42;

  // ── RESERVATION SUMMARY ──
  sectionHeading("RESERVATION SUMMARY");
  const mergedPickupBase = invoiceData.pickupLocation?.name || "—";
  const mergedDropoffBase = invoiceData.returnLocation?.name || mergedPickupBase;
  const mergedPickupSelf = invoiceData.pickupLocation?.is_self_pickup;
  const mergedDropoffSelf = invoiceData.returnLocation?.is_self_pickup;
  const mergedPickupLoc = [mergedPickupBase, invoiceData.pickupLocationDetails ? `/ ${invoiceData.pickupLocationDetails}` : '', mergedPickupSelf ? '(Self Pickup)' : ''].filter(Boolean).join(' ');
  const mergedDropoffLoc = [mergedDropoffBase, invoiceData.returnLocationDetails ? `/ ${invoiceData.returnLocationDetails}` : '', mergedDropoffSelf ? '(Self Pickup)' : ''].filter(Boolean).join(' ');
  infoRow("Pickup Location:", mergedPickupLoc, 0, leftValueMaxWidth);
  infoRowRight("Start Date:", formatDate(invoiceData.startDate), rightValueMaxWidth);
  y += 5;
  infoRow("Dropoff Location:", mergedDropoffLoc, 0, leftValueMaxWidth);
  infoRowRight("End Date:", formatDate(invoiceData.endDate), rightValueMaxWidth);
  y += 5;
  infoRow("Reservation #:", invoiceData.reservationNumber, 0, leftValueMaxWidth);
  infoRowRight("Contract #:", invoiceData.contractNumber, rightValueMaxWidth);
  y += 8;

  // ── VEHICLE INFORMATION ──
  sectionHeading("VEHICLE INFORMATION");
  const licensePlate = invoiceData.vehicle?.license_plate || "—";
  const brandModel = invoiceData.carModel ? `${invoiceData.carModel.brand} ${invoiceData.carModel.model}`.trim() : "—";
  infoRow("Unit / License Nr.:", licensePlate);
  infoRowRight("Brand & Model:", brandModel);
  y += 8;

  // ── RENTER INFORMATION ──
  if (invoiceData.client) {
    sectionHeading("RENTER INFORMATION");
    const clientName = `${invoiceData.client.first_name || ""} ${invoiceData.client.last_name || ""}`.trim() || "N/A";
    infoRow("Name:", clientName);
    if (invoiceData.client.driver_license_number) infoRowRight("Driver's License Nr.:", invoiceData.client.driver_license_number);
    y += 5;
    if (invoiceData.client.date_of_birth) infoRow("Date of Birth:", formatDateOnly(invoiceData.client.date_of_birth));
    if (invoiceData.client.email) infoRowRight("Email:", invoiceData.client.email);
    y += 5;
    if (invoiceData.client.phone) infoRow("Phone:", invoiceData.client.phone);
    const addressParts = [invoiceData.client.address, invoiceData.client.city, invoiceData.client.country].filter(Boolean);
    if (addressParts.length > 0) infoRowRight("Address:", addressParts.join(", "));
    y += 10;

    // ── BILLER INFORMATION (below renter) ─────────────────────
    if (invoiceData.hasSeparateBiller && invoiceData.billerName) {
      sectionHeading("BILLER INFORMATION");
      infoRow("Company / Name:", invoiceData.billerName);
      if (invoiceData.billerEmail) {
        infoRowRight("Email:", invoiceData.billerEmail);
      }
      y += 5;
      if (invoiceData.billerAddress) {
        infoRow("Address:", invoiceData.billerAddress);
      }
      y += 10;
    }
  }


  sectionHeading("CHARGES");
  const col1X = margin;
  const col2X = margin + contentWidth * 0.55;
  const col3X = margin + contentWidth * 0.68;
  const col4X = pageWidth - margin;

  doc.setFillColor(...TABLE_HEADER_BG);
  doc.rect(margin, y - 4, contentWidth, 8, "F");
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...DARK_GRAY);
  doc.text("Description", col1X + 3, y);
  doc.text("QTY", col2X, y, { align: "center" });
  doc.text("Unit Price", col3X, y, { align: "center" });
  doc.text("Amount", col4X - 3, y, { align: "right" });
  y += 7;

  // Tax-inclusive display mode (merged)
  const showInclusiveBreakdownMerged = invoiceData.ratesIncludeTax && invoiceData.taxRate > 0;

  const extractTaxMerged = (inclusiveAmount: number, taxRate: number) => {
    if (taxRate <= 0 || inclusiveAmount === 0) return { exTax: inclusiveAmount, tax: 0, total: inclusiveAmount };
    const tax = inclusiveAmount - inclusiveAmount / (1 + taxRate / 100);
    const taxRounded = Math.round(tax * 100) / 100;
    const exTax = Math.round((inclusiveAmount - taxRounded) * 100) / 100;
    return { exTax, tax: taxRounded, total: inclusiveAmount };
  };

  const getExTaxMergedAmount = (amount: number) => {
    if (!showInclusiveBreakdownMerged) return amount;
    return extractTaxMerged(amount, invoiceData.taxRate).exTax;
  };

  let rowIndex = 0;
  const drawRow = (desc: string, qty: number, unitPrice: number, total: number) => {
    checkPageBreak(7);
    if (rowIndex % 2 === 1) {
      doc.setFillColor(...ROW_ALT_BG);
      doc.rect(margin, y - 3.5, contentWidth, 6, "F");
    }
    // Always show gross (tax-inclusive) amounts — no per-line extraction
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    doc.text(desc, col1X + 3, y);
    doc.text(String(qty), col2X, y, { align: "center" });
    doc.text(fmt(unitPrice), col3X, y, { align: "center" });
    doc.text(fmt(total), col4X - 3, y, { align: "right" });
    y += 6;
    rowIndex++;
  };

  drawRow(`Daily Car Rental Rate`, days, invoiceData.dailyRate, rentalSubtotal);
  if (invoiceData.extras && invoiceData.extras.length > 0) {
    for (const extra of invoiceData.extras) {
      const unitPrice = extra.unit_price || 0;
      const totalPrice = extra.total_price || 0;
      const effectiveQty = unitPrice > 0 ? Math.round(totalPrice / unitPrice) : (extra.quantity || 1);
      drawRow(extra.rental_extras?.name || "Extra", effectiveQty, unitPrice, totalPrice);
    }
  }
  if (invoiceData.pickupFee > 0) drawRow(`Pickup Fee (${invoiceData.pickupLocation?.name || "Location"})`, 1, invoiceData.pickupFee, invoiceData.pickupFee);
  if (invoiceData.dropoffFee > 0) drawRow(`Drop-off Fee (${invoiceData.returnLocation?.name || "Location"})`, 1, invoiceData.dropoffFee, invoiceData.dropoffFee);

  y += 2;
  drawLine(y, 0.3);
  y += 6;

  const totalsLabelX = col3X - 10;

  if (showInclusiveBreakdownMerged) {
    const fallbackInclusive = extractTaxMerged(invoiceData.totalAmount, invoiceData.taxRate);
    const taxDisplay = invoiceData.taxAmount > 0 ? invoiceData.taxAmount : fallbackInclusive.tax;

    // Subtotal (gross, before discount)
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...DARK_GRAY);
    doc.text("Subtotal", totalsLabelX, y, { align: "right" });
    doc.setTextColor(...BLACK);
    doc.text(fmt(invoiceData.grossSubtotal), col4X - 3, y, { align: "right" });
    y += 6;

    if (invoiceData.discountAmount > 0) {
      doc.setTextColor(22, 101, 52);
      doc.text("Discount", totalsLabelX, y, { align: "right" });
      doc.text(`-${fmt(invoiceData.discountAmount)}`, col4X - 3, y, { align: "right" });
      y += 6;
      doc.setTextColor(...DARK_GRAY);
    }

    y += 1;
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(0.6);
    doc.line(totalsLabelX - 30, y, pageWidth - margin, y);
    y += 7;

    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...BLACK);
    doc.text("TOTAL", totalsLabelX, y, { align: "right" });
    doc.text(fmt(invoiceData.totalAmount), col4X - 3, y, { align: "right" });
    if (fmtDual) {
      y += 5;
      doc.setFontSize(8.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...MID_GRAY);
      doc.text(`(${fmtDual(invoiceData.totalAmount)})`, col4X - 3, y, { align: "right" });
    }
    y += 5;

    // Tax informational line
    doc.setFontSize(8);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(...MID_GRAY);
    const taxDualStrMerged = fmtDual ? ` (${fmtDual(taxDisplay)})` : "";
    doc.text(`Incl. ${fmt(taxDisplay)}${taxDualStrMerged} tax (${invoiceData.taxRate}%)`, totalsLabelX, y, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    y += 10;
  } else {
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...DARK_GRAY);
    doc.text("Subtotal", totalsLabelX, y, { align: "right" });
    doc.setTextColor(...BLACK);
    doc.text(fmt(invoiceData.grossSubtotal), col4X - 3, y, { align: "right" });
    y += 6;

    if (invoiceData.discountAmount > 0) {
      doc.setTextColor(22, 101, 52);
      doc.text("Discount", totalsLabelX, y, { align: "right" });
      doc.text(`-${fmt(invoiceData.discountAmount)}`, col4X - 3, y, { align: "right" });
      y += 6;
      doc.setTextColor(...DARK_GRAY);
    }

    if (!invoiceData.ratesIncludeTax && invoiceData.taxRate > 0 && invoiceData.taxAmount > 0) {
      doc.setTextColor(...DARK_GRAY);
      doc.text(`Tax (${invoiceData.taxRate}%)`, totalsLabelX, y, { align: "right" });
      doc.setTextColor(...BLACK);
      doc.text(fmt(invoiceData.taxAmount), col4X - 3, y, { align: "right" });
      y += 6;
    }

    y += 1;
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(0.6);
    doc.line(totalsLabelX - 30, y, pageWidth - margin, y);
    y += 7;

    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...BLACK);
    doc.text("TOTAL DUE", totalsLabelX, y, { align: "right" });
    doc.text(fmt(invoiceData.totalAmount), col4X - 3, y, { align: "right" });
    if (fmtDual) {
      y += 5;
      doc.setFontSize(8.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...MID_GRAY);
      doc.text(`(${fmtDual(invoiceData.totalAmount)})`, col4X - 3, y, { align: "right" });
    }
    y += 10;
  }

  // Payment status
  const paidAmount = invoiceData.amountPaid || 0;
  if (invoiceData.paymentStatus === "paid") {
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(22, 101, 52);
    doc.text("✓ PAID IN FULL", totalsLabelX, y, { align: "right" });
    y += 8;
  } else if (paidAmount > 0) {
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(34, 139, 34);
    doc.text("Amount Paid:", totalsLabelX, y, { align: "right" });
    doc.text(fmt(paidAmount), col4X - 3, y, { align: "right" });
    y += 6;
    const remaining = Math.max(0, invoiceData.totalAmount - paidAmount);
    if (remaining > 0) {
      doc.setTextColor(180, 40, 40);
      doc.setFont("helvetica", "bold");
      doc.text("Balance Due:", totalsLabelX, y, { align: "right" });
      doc.text(fmt(remaining), col4X - 3, y, { align: "right" });
      y += 6;
    }
  }

  // (Tax-inclusive breakdown is now shown in the totals section above)

  if (invoiceData.depositEnabled && invoiceData.depositAmount > 0) {
    y += 4;
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MID_GRAY);
    doc.text(`Security Deposit (refundable): ${fmt(invoiceData.depositAmount)}`, totalsLabelX - 20, y, { align: "right" });
    y += 8;
  }

  // ── DOWNPAYMENT BLOCK (merged) ───────────────────────────────
  if (invoiceData.downpaymentEnabled && invoiceData.downpaymentAmount > 0 && invoiceData.reservationStatus === "pending") {
    y += 6;
    checkPageBreak(36);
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
    doc.text(`A downpayment of ${fmt(invoiceData.downpaymentAmount)} is required to confirm your reservation.`, margin + 5, y);
    y += 6;
    if (invoiceData.downpaymentBankName) { doc.text(`Bank Name: ${invoiceData.downpaymentBankName}`, margin + 5, y); y += 5; }
    if (invoiceData.downpaymentBankAccount) { doc.text(`Bank Account: ${invoiceData.downpaymentBankAccount}`, margin + 5, y); y += 5; }
    if (invoiceData.downpaymentBicSwift) { doc.text(`BIC/SWIFT: ${invoiceData.downpaymentBicSwift}`, margin + 5, y); y += 5; }
    y += 4;
  }

  // ── BANK DETAILS FOOTER (merged) ─────────────────────────────
  const hasBankDetailsMerged = invoiceData.downpaymentBankName || invoiceData.downpaymentBankAccount || invoiceData.downpaymentBankHolder || invoiceData.downpaymentBicSwift;
  if (hasBankDetailsMerged) {
    y += 8;
    const bankParts: string[] = [];
    if (invoiceData.downpaymentBankName) bankParts.push(`Bank: ${invoiceData.downpaymentBankName}`);
    if (invoiceData.downpaymentBankAccount) bankParts.push(`Account: ${invoiceData.downpaymentBankAccount}`);
    if (invoiceData.downpaymentBankHolder) bankParts.push(`Holder: ${invoiceData.downpaymentBankHolder}`);
    if (invoiceData.downpaymentBicSwift) bankParts.push(`BIC/SWIFT: ${invoiceData.downpaymentBicSwift}`);
    checkPageBreak(16);
    drawLine(y, 0.3);
    y += 5;
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...DARK_GRAY);
    doc.text("BANK DETAILS", margin, y);
    y += 4;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MID_GRAY);
    doc.text(bankParts.join("  |  "), margin, y);
    y += 6;
  }

  // Footer
  y += hasBankDetailsMerged ? 4 : 14;
  checkPageBreak(12);
  drawLine(y, 0.3);
  y += 6;
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...MID_GRAY);
  doc.text(`Thank you for choosing ${invoiceData.companyName}. Please retain this document for your records.`, pageWidth / 2, y, { align: "center" });

  // ── CONTRACT SECTION (new page) ──────────────────────────────
  doc.addPage();
  y = margin;

  // Add logo to contract page too
  if (contractData.logoBase64) {
    const logoH = addLogoToDoc(doc, contractData.logoBase64, margin, y, 15, 40);
    if (logoH > 0) y += logoH + 6;
  }

  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BLACK);
  doc.text("VEHICLE RENTAL AGREEMENT", pageWidth / 2, y, { align: "center" });
  y += 8;
  doc.setDrawColor(51, 51, 51);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 102, 102);
  doc.text(`Contract: ${contractData.contractNumber}`, margin, y);
  doc.text(`Reservation: ${contractData.reservationNumber}`, pageWidth - margin, y, { align: "right" });
  y += 10;

  const contractText = contractData.contractTemplateText || "";
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(51, 51, 51);

  if (/<[a-z][\s\S]*>/i.test(contractText)) {
    y = await renderHtmlContractToPdf(doc, contractText, margin, contentWidth, y, pageHeight);
  } else {
    const paragraphs = contractText.split("\n");
    for (const paragraph of paragraphs) {
      const trimmed = paragraph.trim();
      if (trimmed === "") { y += 4; continue; }
      const isHeading = trimmed === trimmed.toUpperCase() && trimmed.length > 2 && trimmed.length < 60;
      if (isHeading) {
        if (y + 14 > pageHeight - margin) { doc.addPage(); y = margin; }
        y += 4;
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text(trimmed, margin, y);
        y += 8;
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
      } else {
        const lines = doc.splitTextToSize(trimmed, contentWidth);
        const blockHeight = lines.length * 5;
        if (y + blockHeight > pageHeight - margin) { doc.addPage(); y = margin; }
        doc.text(lines, margin, y);
        y += blockHeight + 2;
      }
    }
  }

  return doc.output("datauristring").split(",")[1];
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { reservationId, contractId, recipientEmail, customEmail, displayCurrency, emailType, billerEmail: requestBillerEmail, generateOnly, documentType }: EmailRequest = await req.json();

    if (!reservationId) {
      throw new Error("Missing required field: reservationId");
    }

    console.log("Processing request for reservation:", reservationId, generateOnly ? `(generateOnly: ${documentType})` : "");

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

    // Determine recipient email (not required for generateOnly mode)
    const targetEmail = customEmail?.to || recipientEmail || client?.email;
    if (!generateOnly && !targetEmail) {
      throw new Error("No recipient email address available");
    }

    // Handle custom email (simple message without contract)
    if (customEmail) {
      console.log("Sending custom email to:", targetEmail);

      // Fetch tenant settings first (needed for email HTML)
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
      const replyToAddr = (getEmailSetting("email_reply_to", getEmailSetting("business_email", getEmailSetting("company_email"))) || "").trim() || undefined;
      console.log("[custom-email] reply_to resolved to:", replyToAddr || "(none)");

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

      const emailOptions: any = {
        from: `${senderName} <noreply@suavecars.com>`,
        to: [targetEmail],
        subject: customEmail.subject,
        html: customEmailHtml,
      };

      // Add Reply-To if configured
      if (replyToAddr) {
        emailOptions.reply_to = replyToAddr;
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

    // Handle cancellation email
    if (emailType === "cancellation") {
      console.log("Sending cancellation email to:", targetEmail);

      const tenantId = reservation.tenant_id;
      const { data: cancelSettings } = await supabase
        .from("business_settings")
        .select("key, value")
        .eq("tenant_id", tenantId)
        .in("key", ["email_sender_name", "email_reply_to", "company_name", "company_email", "business_name", "business_email", "currency"]);

      const getCancelSetting = (key: string, defaultValue: string = "") => {
        return cancelSettings?.find((s: any) => s.key === key)?.value || defaultValue;
      };

      const cancelCompanyName = getCancelSetting("email_sender_name", getCancelSetting("business_name", getCancelSetting("company_name", "Car Rental")));
      const cancelReplyTo = (getCancelSetting("email_reply_to", getCancelSetting("business_email", getCancelSetting("company_email"))) || "").trim() || undefined;
      const cancelCurrencyCode = getCancelSetting("currency", "EUR");
      const cancelCurrencySymbols: Record<string, string> = { EUR: "€", USD: "$", XCG: "cg" };
      const cancelCs = cancelCurrencySymbols[cancelCurrencyCode] || cancelCurrencyCode + " ";
      const cancelFmt = (amount: number) => `${cancelCs}${amount.toFixed(2)}`;

      const pickupLocation = reservation.pickup_locations;
      const returnLocation = reservation.return_locations;
      const vehicleName = `${carModel?.brand || ""} ${carModel?.model || ""}`.trim();

      const cancellationHtml = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="text-align: center; padding: 20px 0; border-bottom: 2px solid #2563eb;">
    <h1 style="margin: 0; color: #2563eb; font-size: 24px;">${cancelCompanyName}</h1>
  </div>

  <div style="padding: 20px 0;">
    <p>Dear ${client?.first_name || "Customer"},</p>
  </div>

  <div style="background: #fef2f2; border-left: 4px solid #dc2626; padding: 15px 20px; border-radius: 8px; margin: 20px 0;">
    <p style="margin: 0; font-weight: bold; color: #991b1b; font-size: 16px;">❌ Your reservation has been cancelled</p>
    <p style="margin: 8px 0 0 0; color: #991b1b; font-size: 14px;">
      We're sorry to inform you that your reservation has been cancelled. If you believe this was done in error, please don't hesitate to contact us.
    </p>
  </div>

  <div style="background: #f8fafc; border-radius: 8px; padding: 20px; margin: 20px 0;">
    <h2 style="margin: 0 0 15px 0; font-size: 14px; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Cancelled Reservation Details</h2>
    <table style="width: 100%;">
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Reservation #:</td>
        <td style="padding: 8px 0; font-weight: bold;">${reservation.reservation_number}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Vehicle:</td>
        <td style="padding: 8px 0;">${vehicleName}${vehicle?.license_plate ? ` (${vehicle.license_plate})` : ""}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Pickup Date:</td>
        <td style="padding: 8px 0;">${formatDate(reservation.start_date)}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Return Date:</td>
        <td style="padding: 8px 0;">${formatDate(reservation.end_date)}</td>
      </tr>
      ${pickupLocation?.name ? `<tr>
        <td style="padding: 8px 0; color: #64748b;">Pickup Location:</td>
        <td style="padding: 8px 0;">${pickupLocation.name}</td>
      </tr>` : ""}
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Total Amount:</td>
        <td style="padding: 8px 0; font-weight: bold;">${cancelFmt(reservation.total_amount || 0)}</td>
      </tr>
    </table>
  </div>

  <div style="background: #fffbeb; border-left: 4px solid #f59e0b; padding: 15px 20px; border-radius: 8px; margin: 20px 0;">
    <p style="margin: 0; color: #92400e; font-size: 14px;">
      <strong>Deposit / Payment Info:</strong> If you have made any payments or deposits for this reservation, please contact us to arrange a refund.
    </p>
  </div>

  <div style="padding: 20px 0; border-top: 1px solid #eee; margin-top: 20px;">
    ${cancelReplyTo ? `
    <p style="margin: 0; color: #64748b; font-size: 14px;">
      If you have any questions or would like to rebook, please contact us at:
      <a href="mailto:${cancelReplyTo}" style="color: #2563eb; text-decoration: none; font-weight: bold;">${cancelReplyTo}</a>
    </p>
    ` : `
    <p style="margin: 0; color: #64748b; font-size: 14px;">
      If you have any questions or would like to rebook, please don't hesitate to contact us.
    </p>
    `}
    <p style="margin: 15px 0 0 0; color: #64748b; font-size: 14px;">
      Thank you for considering ${cancelCompanyName}. We hope to serve you in the future!
    </p>
  </div>
</body>
</html>`;

      const resendApiKey = Deno.env.get("RESEND_API_KEY");
      if (!resendApiKey) {
        console.log("RESEND_API_KEY not configured. Cancellation email would be sent to:", targetEmail);
        return new Response(
          JSON.stringify({ success: true, message: "Email logged (RESEND_API_KEY not configured)", recipientEmail: targetEmail }),
          { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      const resendModule = await import("https://esm.sh/resend@2.0.0");
      const resend = new resendModule.Resend(resendApiKey);

      const cancelEmailOptions: any = {
        from: `${cancelCompanyName} <noreply@suavecars.com>`,
        to: [targetEmail],
        subject: `Reservation Cancelled — ${reservation.reservation_number}`,
        html: cancellationHtml,
      };
      if (cancelReplyTo) cancelEmailOptions.reply_to = cancelReplyTo;

      const { error: emailError } = await resend.emails.send(cancelEmailOptions);
      if (emailError) throw new Error(`Failed to send cancellation email: ${emailError.message}`);
      console.log("Cancellation email sent to:", targetEmail);

      // Also notify admin
      if (cancelReplyTo && cancelReplyTo !== targetEmail) {
        const clientName = `${client?.first_name || ""} ${client?.last_name || ""}`.trim();
        try {
          await resend.emails.send({
            from: `${cancelCompanyName} <noreply@suavecars.com>`,
            to: [cancelReplyTo],
            subject: `Reservation Cancelled: ${clientName} — ${reservation.reservation_number}`,
            html: cancellationHtml,
          });
          console.log("Admin cancellation notification sent to:", cancelReplyTo);
        } catch (adminErr: any) {
          console.error("Failed to send admin cancellation notification:", adminErr.message);
        }
      }

      return new Response(
        JSON.stringify({ success: true, message: "Cancellation email sent successfully", recipientEmail: targetEmail }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Handle contract email with PDF attachments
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

    // Upsert document snapshot for PDF backup (allows reconstructing old PDFs for 30 days)
    try {
      const snapshotData = {
        reservation: {
          id: reservation.id,
          reservation_number: reservation.reservation_number,
          start_date: reservation.start_date,
          end_date: reservation.end_date,
          daily_rate: reservation.daily_rate,
          total_amount: reservation.total_amount,
          subtotal_before_discount: reservation.subtotal_before_discount,
          coupon_discount_amount: reservation.coupon_discount_amount,
          coupon_code: reservation.coupon_code,
          deposit_amount: reservation.deposit_amount,
          has_separate_biller: reservation.has_separate_biller,
          biller_name: reservation.biller_name,
          biller_email: reservation.biller_email,
          biller_address: reservation.biller_address,
          status: reservation.status,
          notes: reservation.notes,
        },
        client: client ? {
          first_name: client.first_name,
          last_name: client.last_name,
          email: client.email,
          phone: client.phone,
          address: client.address,
          city: client.city,
          country: client.country,
          date_of_birth: client.date_of_birth,
          driver_license_number: client.driver_license_number,
        } : null,
        vehicle: vehicle ? {
          license_plate: vehicle.license_plate,
          car_model: carModel ? { brand: carModel.brand, model: carModel.model, year: carModel.year } : null,
        } : null,
        invoice: invoice ? {
          invoice_number: invoice.invoice_number,
          invoice_type: invoice.invoice_type,
          subtotal: invoice.subtotal,
          discount_amount: invoice.discount_amount,
          tax_amount: invoice.tax_amount,
          total_amount: invoice.total_amount,
          notes: invoice.notes,
          payment_status: invoice.payment_status,
        } : null,
        extras: extras.map((e: any) => ({
          name: e.rental_extras?.name,
          quantity: e.quantity,
          unit_price: e.unit_price,
          total_price: e.total_price,
        })),
        contract: contract ? {
          contract_number: contract.contract_number,
          start_mileage: contract.start_mileage,
          end_mileage: contract.end_mileage,
          fuel_level_start: contract.fuel_level_start,
          fuel_level_end: contract.fuel_level_end,
        } : null,
        snapshot_timestamp: new Date().toISOString(),
      };

      
      await supabase
        .from("document_snapshots")
        .upsert({
          reservation_id: reservation.id,
          tenant_id: reservation.tenant_id,
          snapshot_data: snapshotData,
        }, { onConflict: "reservation_id" });

      console.log("Document snapshot upserted for reservation:", reservation.id);
    } catch (snapshotErr: any) {
      console.error("Failed to upsert document snapshot (non-fatal):", snapshotErr.message);
    }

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
    const companyKvk = getSetting("company_kvk") || undefined;
    const companyCrib = getSetting("company_crib") || undefined;
    const taxRate = parseFloat(getSetting("tax_rate", "0"));
    const ratesIncludeTax = getSetting("rates_include_tax") === "true";
    const depositEnabled = getSetting("deposit_enabled") === "true";
    // Use the reservation's deposit_amount (set from car model) first, fall back to global setting
    const reservationDeposit = parseFloat(reservation.deposit_amount || "0");
    const settingsDeposit = parseFloat(getSetting("deposit_amount", "0"));
    const depositAmount = depositEnabled ? (reservationDeposit > 0 ? reservationDeposit : settingsDeposit) : 0;
    const baseCurrencyCode = getSetting("currency", "EUR");
    const currencyCode = displayCurrency || baseCurrencyCode;
    const currencySymbols: Record<string, string> = { EUR: "€", USD: "$", XCG: "cg" };
    const cs = currencySymbols[currencyCode] || currencyCode + " ";

    // Calculate exchange rate
    const DEFAULT_RATES_TO_USD: Record<string, number> = { USD: 1, EUR: 0.92, XCG: 1.79 };
    let exchangeRate = 1;
    if (currencyCode !== baseCurrencyCode) {
      const rateSetting = getSetting(`exchange_rate_${currencyCode}`);
      if (rateSetting) {
        const rate = parseFloat(rateSetting);
        if (!isNaN(rate) && rate > 0) exchangeRate = rate;
      } else {
        const fromToUsd = DEFAULT_RATES_TO_USD[baseCurrencyCode] || 1;
        const toToUsd = DEFAULT_RATES_TO_USD[currencyCode] || 1;
        exchangeRate = toToUsd / fromToUsd;
      }
    }
    const convert = (amount: number) => amount * exchangeRate;
    const fmt = (amount: number) => `${cs}${convert(amount).toFixed(2)}`;

    // Dual currency settings
    const dualCurrencyEnabled = getSetting("dual_currency_enabled") === "true";
    const dualCurrencyCode = getSetting("dual_currency_code", "");
    let fmtDual: ((amount: number) => string) | null = null;
    if (dualCurrencyEnabled && dualCurrencyCode && dualCurrencyCode !== baseCurrencyCode) {
      const dualCs = currencySymbols[dualCurrencyCode] || dualCurrencyCode + " ";
      const dualRateSetting = getSetting(`exchange_rate_${dualCurrencyCode}`);
      let dualRate = 1;
      if (dualRateSetting) {
        const parsed = parseFloat(dualRateSetting);
        if (!isNaN(parsed) && parsed > 0) dualRate = parsed;
      } else {
        const fromToUsd = DEFAULT_RATES_TO_USD[baseCurrencyCode] || 1;
        const toToUsd = DEFAULT_RATES_TO_USD[dualCurrencyCode] || 1;
        dualRate = toToUsd / fromToUsd;
      }
      fmtDual = (amount: number) => `${dualCs}${(amount * dualRate).toFixed(2)}`;
    }
    
    // Downpayment settings
    const downpaymentEnabled = getSetting("downpayment_enabled") === "true";
    const downpaymentBankAccount = getSetting("downpayment_bank_account");
    const downpaymentBankName = getSetting("downpayment_bank_name");
    const downpaymentBankHolder = getSetting("downpayment_bank_holder");
    const downpaymentBicSwift = getSetting("downpayment_bic_swift");
    const downpaymentAmount = parseFloat(getSetting("downpayment_amount", "0"));
    
    // Email settings
    const emailSenderName = getSetting("email_sender_name", companyName);
    const emailReplyTo = (getSetting("email_reply_to", companyEmail) || "").trim() || undefined;
    console.log("[rental-docs-email] reply_to resolved to:", emailReplyTo || "(none)");

    // Build manage reservation URL
    const siteUrl = Deno.env.get("SITE_URL") || getSetting("site_url", "https://saas.suavecars.com");
    const hasValidCustomDomain = tenantData?.custom_domain && tenantData.custom_domain.includes(".");
    const baseUrl = hasValidCustomDomain
      ? `https://${tenantData.custom_domain}`
      : `${siteUrl}/${tenantData?.slug || "unknown"}`;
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
    const rentalGross = days * (reservation.daily_rate || 0);
    const grossSubtotal = rentalGross + pickupFee + dropoffFee + extrasTotal;
    const discountAmount = parseFloat(invoice?.discount_amount || "0");
    const grossAfterDiscount = grossSubtotal - discountAmount;

    let taxAmount: number;
    let subtotalExTax: number;
    let totalWithTax: number;

    if (ratesIncludeTax) {
      totalWithTax = grossAfterDiscount;
      taxAmount = taxRate > 0 ? (grossAfterDiscount * taxRate) / (100 + taxRate) : 0;
      subtotalExTax = grossAfterDiscount - taxAmount;
    } else {
      subtotalExTax = grossAfterDiscount;
      taxAmount = taxRate > 0 ? subtotalExTax * (taxRate / 100) : 0;
      totalWithTax = subtotalExTax + taxAmount;
    }

    // Normalize to 2 decimals to keep subtotal + tax === total
    taxAmount = Math.round(taxAmount * 100) / 100;
    subtotalExTax = Math.round(subtotalExTax * 100) / 100;
    totalWithTax = Math.round((subtotalExTax + taxAmount) * 100) / 100;

    // Get contract template from settings (or use default)
    const contractTemplate = getSetting("contract_template", DEFAULT_TERMS_AND_CONDITIONS);
    const companySignatureUrl = getSetting("company_signature_url") || undefined;
    const contractTemplateText = replaceContractPlaceholders(contractTemplate, {
      client,
      carModel,
      vehicle,
      pickupLocation,
      returnLocation,
      startDate: reservation.start_date,
      endDate: reservation.end_date,
      dailyRate: reservation.daily_rate || 0,
      totalAmount: totalWithTax,
      depositAmount,
      contractNumber: contract.contract_number,
      reservationNumber: reservation.reservation_number,
      companyName,
      companyAddress,
      companyPhone,
      companyEmail,
      subtotal: subtotalExTax,
      taxAmount,
      extras,
      currencySymbol: cs,
      rentalDays: days,
      companySignatureUrl,
      fuelOut: contract.fuel_level_start || undefined,
      fuelIn: contract.fuel_level_end || undefined,
      odometerOut: contract.start_mileage ?? null,
      odometerIn: contract.end_mileage ?? null,
    });

    // Fetch logo for PDF
    const logoUrl = getSetting("website_logo_url");
    let logoBase64: string | null = null;
    if (logoUrl) {
      console.log("Fetching logo for PDF from:", logoUrl);
      logoBase64 = await loadLogoAsBase64(logoUrl);
      if (logoBase64) {
        console.log("Logo loaded successfully for PDF");
      } else {
        console.log("Failed to load logo, PDF will be generated without it");
      }
    }

    // Check document mode setting
    const documentMode = getSetting("document_mode", "separate");
    const isMergedMode = documentMode === "merged";

    // Build common invoice data
    const invoicePdfData = {
      invoiceNumber: invoice?.invoice_number || "PENDING",
      invoiceDate: invoice?.invoice_date ? new Date(invoice.invoice_date + "T00:00:00") : (invoice?.created_at ? new Date(invoice.created_at) : new Date()),
      contractNumber: contract.contract_number,
      reservationNumber: reservation.reservation_number,
      client,
      vehicle,
      carModel,
      pickupLocation,
      returnLocation,
      pickupLocationDetails: reservation.pickup_location_details || undefined,
      returnLocationDetails: reservation.return_location_details || undefined,
      startDate: reservation.start_date,
      endDate: reservation.end_date,
      dailyRate: convert(reservation.daily_rate || 0),
      totalAmount: convert(totalWithTax),
      extras: extras.map((e: any) => ({
        ...e,
        unit_price: convert(e.unit_price || 0),
        total_price: convert(e.total_price || 0),
      })),
      pickupFee: convert(pickupFee),
      dropoffFee: convert(dropoffFee),
      companyName,
      companyAddress,
      companyPhone,
      companyEmail,
      companyKvk,
      companyCrib,
      taxRate,
      ratesIncludeTax,
      taxAmount: convert(taxAmount),
      subtotal: convert(subtotalExTax),
      grossSubtotal: convert(grossSubtotal),
      discountAmount: convert(discountAmount),
      depositEnabled,
      depositAmount: convert(depositAmount),
      currencySymbol: cs,
      downpaymentEnabled,
      downpaymentAmount: convert(downpaymentAmount),
      downpaymentBankName,
      downpaymentBankAccount,
      downpaymentBankHolder,
      downpaymentBicSwift,
      reservationStatus: reservation.status,
      paymentStatus: invoice?.payment_status || "pending",
      amountPaid: convert(invoice?.amount_paid || 0),
      logoBase64,
      dualCurrencySymbol: fmtDual ? (currencySymbols[dualCurrencyCode] || dualCurrencyCode + " ") : undefined,
      dualCurrencyRate: fmtDual ? (() => {
        const r = getSetting(`exchange_rate_${dualCurrencyCode}`);
        if (r) { const p = parseFloat(r); if (!isNaN(p) && p > 0) return p; }
        const fromU = DEFAULT_RATES_TO_USD[baseCurrencyCode] || 1;
        const toU = DEFAULT_RATES_TO_USD[dualCurrencyCode] || 1;
        return toU / fromU;
      })() : undefined,
      hasSeparateBiller: !!reservation.has_separate_biller,
      billerName: reservation.biller_name || undefined,
      billerEmail: reservation.biller_email || undefined,
      billerAddress: reservation.biller_address || undefined,
    };

    const contractPdfData = {
      contractNumber: contract.contract_number,
      reservationNumber: reservation.reservation_number,
      companyName,
      contractTemplateText,
      logoBase64,
    };

    // ── GENERATE-ONLY MODE: return PDF(s) without sending email ──
    if (generateOnly) {
      console.log("generateOnly mode — generating only the requested document");

      if (documentType === "invoice") {
        const invoiceBase64 = generateInvoicePDF(invoicePdfData);
        return new Response(
          JSON.stringify({ success: true, pdfs: [{ filename: `Invoice-${invoice?.invoice_number || reservation.reservation_number}.pdf`, content: invoiceBase64 }] }),
          { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }
      if (documentType === "contract") {
        const contractBase64 = await generateContractPDF(contractPdfData);
        return new Response(
          JSON.stringify({ success: true, pdfs: [{ filename: `Contract-${contract.contract_number}.pdf`, content: contractBase64 }] }),
          { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }
      if (documentType === "merged") {
        const mergedBase64 = await generateMergedPDF(invoicePdfData, contractPdfData);
        return new Response(
          JSON.stringify({ success: true, pdfs: [{ filename: `Rental-Package-${reservation.reservation_number}.pdf`, content: mergedBase64 }] }),
          { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      // Default: generate based on document mode setting
      if (isMergedMode) {
        const mergedBase64 = await generateMergedPDF(invoicePdfData, contractPdfData);
        return new Response(
          JSON.stringify({ success: true, pdfs: [{ filename: `Rental-Package-${reservation.reservation_number}.pdf`, content: mergedBase64 }] }),
          { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      } else {
        const invoiceBase64 = generateInvoicePDF(invoicePdfData);
        const contractBase64 = await generateContractPDF(contractPdfData);
        return new Response(
          JSON.stringify({ success: true, pdfs: [
            { filename: `Invoice-${invoice?.invoice_number || reservation.reservation_number}.pdf`, content: invoiceBase64 },
            { filename: `Contract-${contract.contract_number}.pdf`, content: contractBase64 },
          ] }),
          { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }
    }

    // ── EMAIL MODE: generate attachments and send ──
    let attachments: Array<{ filename: string; content: string }>;

    if (isMergedMode) {
      console.log("Generating MERGED Invoice + Contract PDF...");
      const mergedBase64 = await generateMergedPDF(invoicePdfData, contractPdfData);
      attachments = [
        {
          filename: `Rental-Package-${reservation.reservation_number}.pdf`,
          content: mergedBase64,
        },
      ];
      console.log("Merged PDF generated successfully");
    } else {
      console.log("Generating separate Invoice and Contract PDFs...");
      const invoiceBase64 = generateInvoicePDF(invoicePdfData);
      const contractBase64 = await generateContractPDF(contractPdfData);
      attachments = [
        {
          filename: `Invoice-${invoice?.invoice_number || reservation.reservation_number}.pdf`,
          content: invoiceBase64,
        },
        {
          filename: `Contract-${contract.contract_number}.pdf`,
          content: contractBase64,
        },
      ];
      console.log("Invoice and Contract PDFs generated successfully");
    }

    // Build email HTML
    const startDateFormatted = formatDate(reservation.start_date);
    const endDateFormatted = formatDate(reservation.end_date);

    const toExTaxAmount = (amount: number) => {
      if (!(ratesIncludeTax && taxRate > 0)) return amount;
      const tax = amount - amount / (1 + taxRate / 100);
      const taxRounded = Math.round(tax * 100) / 100;
      return Math.round((amount - taxRounded) * 100) / 100;
    };
    const fmtCharge = (amount: number) => fmt(toExTaxAmount(amount));
    const subtotalLabel = ratesIncludeTax && taxRate > 0 ? "Subtotal (excl. tax)" : "Subtotal";
    const subtotalDisplay = discountAmount > 0
      ? (ratesIncludeTax && taxRate > 0 ? toExTaxAmount(grossSubtotal) : grossSubtotal)
      : subtotalExTax;

    const extrasHtml = extras.length > 0
      ? extras.map((e: any) => {
          const uP = e.unit_price || 0;
          const tP = e.total_price || 0;
          const eQty = uP > 0 ? Math.round(tP / uP) : (e.quantity || 1);
          return `
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #eee;">${e.rental_extras?.name || "Extra"} (x${eQty})</td>
            <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: right;">${fmtCharge(tP)}</td>
          </tr>
        `;
        }).join("")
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

  ${emailType === "modification" ? `
  <div style="background: #dbeafe; border-left: 4px solid #2563eb; padding: 15px 20px; border-radius: 8px; margin: 20px 0;">
    <p style="margin: 0; font-weight: bold; color: #1e40af; font-size: 16px;">📝 Your reservation has been updated</p>
    <p style="margin: 8px 0 0 0; color: #1e3a8a; font-size: 14px;">
      Changes have been made to your reservation. Please review the updated details below and find your updated rental documents attached.
    </p>
  </div>
  ` : ""}

  <div style="padding: 20px 0;">
    <p>Dear ${client?.first_name || "Customer"},</p>
    <p>${emailType === "modification"
      ? `Your reservation has been updated. Please find your updated rental documents attached${isMergedMode ? " as a combined PDF document" : " as separate PDF documents"}.`
      : `Thank you for your reservation! Please find your rental documents attached${isMergedMode ? " as a combined PDF document" : " as separate PDF documents"}.`
    }</p>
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

  ${reservation.has_separate_biller && reservation.biller_name ? `
  <div style="background: #f8fafc; border-radius: 8px; padding: 20px; margin: 20px 0;">
    <h2 style="margin: 0 0 15px 0; font-size: 16px; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Biller Details</h2>
    <table style="width: 100%;">
      <tr>
        <td style="padding: 8px 0; color: #64748b;">Company / Name:</td>
        <td style="padding: 8px 0; font-weight: bold;">${reservation.biller_name}</td>
      </tr>
      ${reservation.biller_email ? `<tr>
        <td style="padding: 8px 0; color: #64748b;">Email:</td>
        <td style="padding: 8px 0;">${reservation.biller_email}</td>
      </tr>` : ""}
      ${reservation.biller_address ? `<tr>
        <td style="padding: 8px 0; color: #64748b;">Address:</td>
        <td style="padding: 8px 0;">${reservation.biller_address}</td>
      </tr>` : ""}
    </table>
  </div>
  ` : ""}

  <div style="background: #f8fafc; border-radius: 8px; padding: 20px; margin: 20px 0;">
    <h2 style="margin: 0 0 15px 0; font-size: 16px; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Charges</h2>
    <table style="width: 100%;">
      <tr>
      <td style="padding: 8px 0; border-bottom: 1px solid #eee;">Vehicle Rental — ${days} day${days > 1 ? "s" : ""} × ${fmtCharge(reservation.daily_rate || 0)}</td>
        <td style="padding: 8px 0; border-bottom: 1px solid #eee; text-align: right;">${fmtCharge(days * (reservation.daily_rate || 0))}</td>
      </tr>
      ${extrasHtml}
      ${pickupFee > 0 ? `
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #eee;">Pickup Fee (${pickupLocation?.name || "Location"})</td>
        <td style="padding: 8px 0; border-bottom: 1px solid #eee; text-align: right;">${fmtCharge(pickupFee)}</td>
      </tr>
      ` : ""}
      ${dropoffFee > 0 ? `
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #eee;">Drop-off Fee (${returnLocation?.name || "Location"})</td>
        <td style="padding: 8px 0; border-bottom: 1px solid #eee; text-align: right;">${fmtCharge(dropoffFee)}</td>
      </tr>
      ` : ""}
      ${taxRate > 0 || discountAmount > 0 ? `
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #eee; color: #64748b;">${subtotalLabel}</td>
        <td style="padding: 8px 0; border-bottom: 1px solid #eee; text-align: right;">${fmt(subtotalDisplay)}</td>
      </tr>
      ` : ''}
      ${discountAmount > 0 ? `
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #eee; color: #166534;">Discount</td>
        <td style="padding: 8px 0; border-bottom: 1px solid #eee; text-align: right; color: #166534;">-${fmt(discountAmount)}</td>
      </tr>
      ` : ''}
      ${taxRate > 0 ? `
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #eee; color: #64748b;">Tax (${taxRate}%)</td>
        <td style="padding: 8px 0; border-bottom: 1px solid #eee; text-align: right;">${fmt(taxAmount)}</td>
      </tr>
      ` : ''}
      <tr>
        <td style="padding: 12px 0; font-size: 18px; font-weight: bold;">TOTAL${ratesIncludeTax && taxRate > 0 ? ' (incl. tax)' : ''}</td>
        <td style="padding: 12px 0; font-size: 18px; font-weight: bold; text-align: right;">
          ${fmt(totalWithTax)}${fmtDual ? `<br><span style="font-size: 13px; color: #64748b; font-weight: normal;">(${fmtDual(totalWithTax)})</span>` : ""}
        </td>
      </tr>
      ${invoice?.payment_status === "paid" ? `
      <tr>
        <td colspan="2" style="padding: 8px 12px; background: #dcfce7; border-radius: 6px; text-align: center; color: #166534; font-weight: bold;">
          ✅ PAID IN FULL
        </td>
      </tr>
      ` : invoice?.payment_status === "partial" ? `
      <tr>
        <td style="padding: 8px 0; color: #166534;">Amount Paid</td>
        <td style="padding: 8px 0; text-align: right; color: #166534; font-weight: bold;">${fmt(invoice?.amount_paid || 0)}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #b45309; font-weight: bold;">Balance Due</td>
        <td style="padding: 8px 0; text-align: right; color: #b45309; font-weight: bold;">${fmt((reservation.total_amount || 0) - (invoice?.amount_paid || 0))}</td>
      </tr>
      ` : downpaymentEnabled && reservation.status === "pending" ? `
      <tr>
        <td colspan="2" style="padding: 8px 12px; background: #fef3c7; border-radius: 6px; text-align: center; color: #92400e; font-weight: bold;">
          ⏳ Payment Pending
        </td>
      </tr>
      ` : ``}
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
      console.log("Separate Invoice and Contract PDFs generated and would be attached");

      return new Response(
        JSON.stringify({
          success: true,
          message: "Email logged (RESEND_API_KEY not configured). Separate Invoice and Contract PDFs were generated.",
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

    console.log("Sending email with separate Invoice and Contract PDF attachments...");
    
    // Determine biller email from reservation or request body
    // Organisation billing: when billing_organisation_id is set, invoice goes to org email
    let orgEmail: string | null = null;
    if (reservation.billing_organisation_id) {
      const { data: orgData } = await supabase
        .from("organisations")
        .select("email")
        .eq("id", reservation.billing_organisation_id)
        .single();
      if (orgData?.email) {
        orgEmail = orgData.email;
      }
    }

    const billerEmail = orgEmail
      ? orgEmail
      : (reservation.has_separate_biller && reservation.biller_email)
        ? reservation.biller_email
        : (requestBillerEmail || null);

    // When a separate biller / org exists, send TO biller and CC client
    // Otherwise send TO client as usual
    const emailOptions: any = {
      from: `${emailSenderName} <noreply@suavecars.com>`,
      to: billerEmail ? [billerEmail] : [targetEmail],
      subject: emailType === "modification"
        ? `Reservation Updated — ${reservation.reservation_number}`
        : `Rental Documents - ${reservation.reservation_number}`,
      html: emailHtml,
      attachments,
    };

    // CC the client when sending to biller (so client still gets the docs)
    if (billerEmail && billerEmail !== targetEmail) {
      emailOptions.cc = [targetEmail];
    }

    // Add Reply-To if configured
    if (emailReplyTo) {
      emailOptions.reply_to = emailReplyTo;
    }

    const { error: emailError } = await resend.emails.send(emailOptions);

    if (emailError) {
      throw new Error(`Failed to send email: ${emailError.message}`);
    }

    console.log("Email sent successfully with separate Invoice and Contract PDFs to:", targetEmail);

    // Log successful email send
    try {
      await supabase.from("email_send_logs").insert({
        reservation_id: reservationId,
        tenant_id: reservation.tenant_id,
        email_type: emailType || "confirmation",
        status: "sent",
        retry_count: 0,
      });
      console.log("Email send logged successfully");
    } catch (logErr: any) {
      console.error("Failed to log email send (non-fatal):", logErr.message);
    }

    // Track document events for each document sent
    try {
      const docTypes: string[] = [];
      if (isMergedMode) {
        docTypes.push("contract", "invoice");
      } else {
        docTypes.push("contract", "invoice");
      }
      const primaryRecipient = billerEmail || targetEmail;
      for (const dt of docTypes) {
        await supabase.from("document_events").insert({
          reservation_id: reservationId,
          tenant_id: reservation.tenant_id,
          document_type: dt,
          sent_at: new Date().toISOString(),
          sent_to_email: primaryRecipient,
        });
      }
      console.log("Document events logged for:", docTypes.join(", "));
    } catch (docEvtErr: any) {
      console.error("Failed to log document events (non-fatal):", docEvtErr.message);
    }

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
    <h1 style="margin: 0; color: #2563eb; font-size: 24px;">${emailType === "modification" ? "Reservation Updated" : "New Reservation"}</h1>
  </div>

  <div style="padding: 20px 0;">
    <p>${emailType === "modification" ? "A reservation has been updated." : "A new reservation has been created."}</p>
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
    </table>
  </div>

  <div style="background: #f8fafc; border-radius: 8px; padding: 20px; margin: 20px 0;">
    <h2 style="margin: 0 0 15px 0; font-size: 16px; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Charges</h2>
    <table style="width: 100%;">
      <tr>
        <td style="padding: 6px 0; color: #64748b;">Vehicle Rental — ${days} day${days > 1 ? "s" : ""} × ${fmt(reservation.daily_rate || 0)}</td>
        <td style="padding: 6px 0; text-align: right;">${fmt(days * (reservation.daily_rate || 0))}</td>
      </tr>
      ${extras.length > 0 ? extras.map((e: any) => `
      <tr>
        <td style="padding: 6px 0; color: #64748b;">${e.rental_extra?.name || "Extra"} × ${e.quantity || 1}</td>
        <td style="padding: 6px 0; text-align: right;">${fmt(e.total_price || 0)}</td>
      </tr>`).join("") : ""}
      ${taxRate > 0 || discountAmount > 0 ? `
      <tr>
        <td style="padding: 6px 0; color: #64748b;">Subtotal</td>
        <td style="padding: 6px 0; text-align: right;">${fmt(discountAmount > 0 ? grossSubtotal : subtotalExTax)}</td>
      </tr>` : ""}
      ${discountAmount > 0 ? `
      <tr>
        <td style="padding: 6px 0; color: #166534;">Discount</td>
        <td style="padding: 6px 0; text-align: right; color: #166534;">-${fmt(discountAmount)}</td>
      </tr>` : ""}
      ${taxRate > 0 ? `
      <tr>
        <td style="padding: 6px 0; color: #64748b;">Tax (${taxRate}%)</td>
        <td style="padding: 6px 0; text-align: right;">${fmt(taxAmount)}</td>
      </tr>` : ""}
      <tr style="border-top: 2px solid #e2e8f0;">
        <td style="padding: 8px 0; font-weight: bold; font-size: 16px;">Total</td>
        <td style="padding: 8px 0; font-weight: bold; font-size: 16px; text-align: right;">${fmt(totalWithTax)}</td>
      </tr>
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
          subject: emailType === "modification"
            ? `Reservation Updated: ${clientName} — ${reservation.reservation_number}`
            : `New Reservation: ${clientName} — ${reservation.reservation_number}`,
          html: adminHtml,
        });
        console.log("Admin notification sent to:", emailReplyTo);
      } catch (adminErr: any) {
        console.error("Failed to send admin notification:", adminErr.message);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Email sent successfully with separate Invoice and Contract PDFs attached",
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
