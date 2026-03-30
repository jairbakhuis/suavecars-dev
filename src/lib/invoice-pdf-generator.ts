import jsPDF from "jspdf";
import { format } from "date-fns";
import { formatReservationDateTime } from "./date-time-utils";
import { Invoice } from "@/hooks/use-invoices";
import { formatCurrencySimple } from "@/hooks/use-currency";
import { extractTaxFromInclusive } from "@/lib/pricing-utils";
import { addLogoToHeader } from "./pdf-logo-helper";
import { ContractData, processContractTemplate } from "./contract-template";
import { renderHtmlToPdf } from "./pdf-html-renderer";
import type { PaymentRecord } from "@/hooks/use-payment-records";
import type { VehicleInspection } from "@/hooks/use-vehicle-inspections";
import type { InvoiceItem } from "@/hooks/use-invoice-items";

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface InvoicePDFData {
  invoice: Invoice;
  companyInfo: {
    name: string;
    address?: string;
    phone?: string;
    email?: string;
    kvk?: string;
    cribNumber?: string;
  };
  taxRate?: number;
  ratesIncludeTax?: boolean;
  currencyCode?: string;
  logoUrl?: string;
  extras?: InvoiceLineItem[];
  dualCurrencyCode?: string;
  dualCurrencyRate?: number;
  pickupFee?: number;
  dropoffFee?: number;
  pickupLocationName?: string;
  dropoffLocationName?: string;
  downpaymentEnabled?: boolean;
  downpaymentAmount?: number;
  downpaymentBankName?: string;
  downpaymentBankAccount?: string;
  downpaymentBankHolder?: string;
  downpaymentBicSwift?: string;
  /** Tiered discount (weekly/monthly) info for display */
  tieredDiscountAmount?: number;
  tieredDiscountLabel?: string;
  /** Organisation billing */
  billingOrganisation?: {
    name: string;
    email: string;
    address?: string | null;
    tax_id?: string | null;
  } | null;
  /** Settlement-specific data */
  paymentRecords?: PaymentRecord[];
  inspections?: VehicleInspection[];
  invoiceItems?: InvoiceItem[];
}

// Color constants — neutral palette
const BLACK = [33, 33, 33] as const;
const DARK_GRAY = [68, 68, 68] as const;
const MID_GRAY = [120, 120, 120] as const;
const LIGHT_GRAY = [200, 200, 200] as const;
const TABLE_HEADER_BG = [240, 240, 240] as const;
const ROW_ALT_BG = [248, 248, 248] as const;

export async function generateInvoicePdf(data: InvoicePDFData): Promise<Blob> {
  const { invoice, companyInfo, taxRate = 0, ratesIncludeTax = false, currencyCode = "EUR", logoUrl, extras = [], dualCurrencyCode, dualCurrencyRate, pickupFee = 0, dropoffFee = 0, pickupLocationName, dropoffLocationName, downpaymentEnabled, downpaymentAmount, downpaymentBankName, downpaymentBankAccount, downpaymentBankHolder, downpaymentBicSwift, tieredDiscountAmount = 0, tieredDiscountLabel, billingOrganisation, paymentRecords = [], inspections = [], invoiceItems = [] } = data;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const fmt = (amount: number) => formatCurrencySimple(r2(amount), currencyCode);
  const fmtDual = dualCurrencyCode && dualCurrencyRate ? (amount: number) => formatCurrencySimple(r2(amount * dualCurrencyRate), dualCurrencyCode) : null;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const checkPageBreak = (needed: number) => {
    if (y + needed > pageHeight - 20) {
      doc.addPage();
      y = margin;
    }
  };

  // Helper to draw a horizontal line
  const drawLine = (yPos: number, weight = 0.3) => {
    doc.setDrawColor(...LIGHT_GRAY);
    doc.setLineWidth(weight);
    doc.line(margin, yPos, pageWidth - margin, yPos);
  };

  // ── HEADER ──────────────────────────────────────────────────
  // Logo on left, company info on right
  const logoHeight = await addLogoToHeader(doc, logoUrl, margin, y);
  const headerStartY = y;

  // Company info block (right-aligned)
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BLACK);
  doc.text(companyInfo.name, pageWidth - margin, y + 2, { align: "right" });
  y = headerStartY + 7;
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...MID_GRAY);

  const companyLines: string[] = [];
  if (companyInfo.address) companyLines.push(companyInfo.address);
  const contactParts: string[] = [];
  if (companyInfo.phone) contactParts.push(`Tel: ${companyInfo.phone}`);
  if (companyInfo.email) contactParts.push(companyInfo.email);
  if (contactParts.length > 0) companyLines.push(contactParts.join(" | "));
  const regParts: string[] = [];
  if (companyInfo.kvk) regParts.push(`KVK: ${companyInfo.kvk}`);
  if (companyInfo.cribNumber) regParts.push(`CRIB: ${companyInfo.cribNumber}`);
  if (regParts.length > 0) companyLines.push(regParts.join(" | "));

  companyLines.forEach((line) => {
    doc.text(line, pageWidth - margin, y, { align: "right" });
    y += 3.5;
  });

  // Make sure y accounts for logo height
  y = Math.max(y, headerStartY + logoHeight + 2) + 4;

  // Thick separator
  doc.setDrawColor(...BLACK);
  doc.setLineWidth(0.8);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // ── TITLE + INVOICE INFO ───────────────────────────────────
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BLACK);
  const titleText = invoice.invoice_type === "settlement" ? "FINAL SETTLEMENT" : invoice.invoice_type === "damage" ? "DAMAGE INVOICE" : "RENTAL INVOICE";
  doc.text(titleText, margin, y);

  // Invoice # and Date on the right
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...DARK_GRAY);
  doc.text(`Invoice #: ${invoice.invoice_number}`, pageWidth - margin, y - 5, { align: "right" });
  const invoiceDateStr = (invoice as any).invoice_date
    ? format(new Date((invoice as any).invoice_date + "T00:00:00"), "MMMM d, yyyy")
    : format(new Date(invoice.created_at), "MMMM d, yyyy 'at' HH:mm");
  doc.text(`Date: ${invoiceDateStr}`, pageWidth - margin, y, { align: "right" });
  // Due date — hide for fully paid invoices (especially settlements)
  const showDueDate = invoice.due_date && invoice.payment_status !== "paid";
  if (showDueDate) {
    doc.text(`Due: ${formatReservationDateTime(invoice.due_date!, "MMMM d, yyyy")}`, pageWidth - margin, y + 5, { align: "right" });
  } else if (invoice.payment_status === "paid") {
    doc.setTextColor(34, 139, 34);
    doc.setFont("helvetica", "bold");
    doc.text("PAID", pageWidth - margin, y + 5, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...DARK_GRAY);
  }
  y += 10;

  drawLine(y, 0.4);
  y += 8;

  // ── DATA ────────────────────────────────────────────────────
  const reservation = invoice.reservations;
  const client = invoice.clients;
  const vehicle = reservation?.vehicles;
  const carModel = vehicle?.car_models;

  // Helper to draw a section heading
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

  // Helper to draw a key-value row (two-column layout)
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

  const halfWidth = contentWidth / 2;

  // ── RESERVATION SUMMARY ────────────────────────────────────
  if (reservation) {
    sectionHeading("RESERVATION SUMMARY");

    const pickupLocBase = reservation.pickup_location?.name || "—";
    const returnLocObj = reservation.return_location;
    const dropoffLocBase = returnLocObj?.name || pickupLocBase;
    const locDetails = reservation.pickup_location_details;
    const returnLocDetails = (reservation as any).return_location_details;
    const pickupSelf = (reservation.pickup_location as any)?.is_self_pickup;
    const dropoffSelf = (returnLocObj as any)?.is_self_pickup;
    const pickupLoc = [pickupLocBase, locDetails ? `/ ${locDetails}` : '', pickupSelf ? '(Self Pickup)' : ''].filter(Boolean).join(' ');
    const dropoffLoc = [dropoffLocBase, returnLocDetails ? `/ ${returnLocDetails}` : '', dropoffSelf ? '(Self Pickup)' : ''].filter(Boolean).join(' ');
    const startDate = formatReservationDateTime(new Date(reservation.start_date), "MMM d, yyyy HH:mm");
    const endDate = formatReservationDateTime(new Date(reservation.end_date), "MMM d, yyyy HH:mm");

    const locMaxWidth = halfWidth - 42 - 4; // leave gap before date column

    // Two-column info
    infoRow("Pickup Location:", pickupLoc, 0, locMaxWidth);
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...MID_GRAY);
    doc.text("Start Date:", margin + halfWidth, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    doc.text(startDate, margin + halfWidth + 42, y);
    y += 5;

    infoRow("Dropoff Location:", dropoffLoc, 0, locMaxWidth);
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...MID_GRAY);
    doc.text("End Date:", margin + halfWidth, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    doc.text(endDate, margin + halfWidth + 42, y);
    y += 5;

    // Reservation number
    infoRow("Reservation #:", reservation.reservation_number);
    y += 8;
  }

  // ── VEHICLE INFORMATION ────────────────────────────────────
  if (vehicle || carModel) {
    sectionHeading("VEHICLE INFORMATION");

    const licensePlate = vehicle?.license_plate || "—";
    const brandModel = carModel ? `${carModel.brand} ${carModel.model}`.trim() : "—";

    infoRow("Unit / License Nr.:", licensePlate);
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...MID_GRAY);
    doc.text("Brand & Model:", margin + halfWidth, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    doc.text(brandModel, margin + halfWidth + 42, y);
    y += 8;
  }

  // ── RENTER / BILLING PARTY INFORMATION ──────────────────────
  if (client) {
    const hasBiller = reservation && (reservation as any).has_separate_biller;
    const billerName = (reservation as any)?.biller_name;
    const billerEmailVal = (reservation as any)?.biller_email;
    const billerAddress = (reservation as any)?.biller_address;

    // When billing_organisation is provided, show org as primary billing party
    if (billingOrganisation) {
      sectionHeading("BILLING PARTY");
      infoRow("Organisation:", billingOrganisation.name);
      if (billingOrganisation.email) {
        doc.setFontSize(8.5);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(...MID_GRAY);
        doc.text("Email:", margin + halfWidth, y);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(...BLACK);
        doc.text(billingOrganisation.email, margin + halfWidth + 42, y);
      }
      y += 5;
      if (billingOrganisation.address) {
        infoRow("Address:", billingOrganisation.address);
        y += 5;
      }
      if (billingOrganisation.tax_id) {
        infoRow("Tax ID:", billingOrganisation.tax_id);
        y += 5;
      }
      // Renter line (secondary)
      const clientName = `${client.first_name} ${client.last_name}`.trim();
      infoRow("Renter:", clientName);
      y += 10;
    } else {
      sectionHeading("RENTER INFORMATION");

      const clientName = `${client.first_name} ${client.last_name}`.trim();

      // Row 1: Name + License
      infoRow("Name:", clientName);
      if (client.driver_license_number) {
        doc.setFontSize(8.5);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(...MID_GRAY);
        doc.text("Driver's License Nr.:", margin + halfWidth, y);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(...BLACK);
        doc.text(client.driver_license_number, margin + halfWidth + 42, y);
      }
      y += 5;

      // Row 2: DOB + Email
      if (client.date_of_birth) {
        infoRow("Date of Birth:", formatReservationDateTime(client.date_of_birth, "MMM d, yyyy"));
      }
      if (client.email) {
        doc.setFontSize(8.5);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(...MID_GRAY);
        doc.text("Email:", margin + halfWidth, y);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(...BLACK);
        doc.text(client.email, margin + halfWidth + 42, y);
      }
      y += 5;

      // Row 3: Phone + Address
      if (client.phone) {
        infoRow("Phone:", client.phone);
      }
      const addressParts = [client.address, client.city, client.country].filter(Boolean);
      if (addressParts.length > 0) {
        doc.setFontSize(8.5);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(...MID_GRAY);
        doc.text("Address:", margin + halfWidth, y);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(...BLACK);
        const addressText = addressParts.join(", ");
        const addrLines = doc.splitTextToSize(addressText, halfWidth - 44);
        addrLines.forEach((line: string, idx: number) => {
          doc.text(line, margin + halfWidth + 42, y + idx * 4);
        });
      }
      y += 10;

      // ── BILLER INFORMATION (below renter) ─────────────────────
      if (hasBiller && billerName) {
        sectionHeading("BILLER INFORMATION");
        infoRow("Company / Name:", billerName);
        if (billerEmailVal) {
          doc.setFontSize(8.5);
          doc.setFont("helvetica", "bold");
          doc.setTextColor(...MID_GRAY);
          doc.text("Email:", margin + halfWidth, y);
          doc.setFont("helvetica", "normal");
          doc.setTextColor(...BLACK);
          doc.text(billerEmailVal, margin + halfWidth + 42, y);
        }
        y += 5;
        if (billerAddress) {
          infoRow("Address:", billerAddress);
        }
        y += 10;
      }
    }
  }

  // ── CHARGES TABLE ──────────────────────────────────────────
  sectionHeading("CHARGES");

  // Table columns
  const col1X = margin; // Description
  const col2X = margin + contentWidth * 0.55; // QTY
  const col3X = margin + contentWidth * 0.68; // Unit Price
  const col4X = pageWidth - margin; // Amount (right-aligned)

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

  // Build line items
  const lineItems: InvoiceLineItem[] = [];

  if (invoice.invoice_type === "settlement") {
    // Settlement: use invoice_items first, fallback to notes parsing
    const settlementItems = invoiceItems.filter(i => i.line_type !== "tax" && i.line_type !== "deposit");
    if (settlementItems.length > 0) {
      settlementItems.forEach(item => {
        // Normalize Unicode in description
        const desc = (item.description || "Charge").replace(/→/g, "to").replace(/×/g, "x");
        lineItems.push({
          description: desc,
          quantity: item.quantity,
          unitPrice: r2(item.unit_amount),
          total: r2(item.total_amount),
        });
      });
    } else {
      // Fallback: parse notes for legacy settlements
      const notes = invoice.notes || "";
      const noteLines = notes.split("\n");

      // Extract vehicle rental from notes
      const rentalLine = noteLines.find(l => l.startsWith("Vehicle rental"));
      if (rentalLine) {
        const rentalMatch = rentalLine.match(/:\s*([\d.]+)/);
        const rentalAmount = rentalMatch ? parseFloat(rentalMatch[1]) : 0;
        if (rentalAmount > 0) {
          // Try to get rental details from reservation
          let rentalDesc = "Vehicle Rental";
          if (reservation) {
            const start = new Date(reservation.start_date);
            const end = new Date(reservation.end_date);
            const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
            const dailyRate = reservation.daily_rate || 0;
            const startStr = format(start, "MMM d");
            const endStr = format(end, "MMM d");
            rentalDesc = `Vehicle Rental (${startStr} - ${endStr}, ${days} days x ${fmt(dailyRate)}/day)`;
          }
          lineItems.push({ description: rentalDesc, quantity: 1, unitPrice: r2(rentalAmount), total: r2(rentalAmount) });
        }
      }

      // Extract fuel
      const fuelLine = noteLines.find(l => l.startsWith("Fuel surcharge:"));
      if (fuelLine) {
        const fuelMatch = fuelLine.match(/Fuel surcharge:\s*([\d.]+)/);
        const fuelAmount = fuelMatch ? parseFloat(fuelMatch[1]) : 0;
        if (fuelAmount > 0) {
          let fuelDesc = fuelLine.replace(/Fuel surcharge:\s*[\d.]+\s*/, "").replace(/^\(/, "").replace(/\)$/, "");
          fuelDesc = fuelDesc.replace(/→/g, "to").replace(/×/g, "x");
          lineItems.push({ description: `Fuel Surcharge${fuelDesc ? ` (${fuelDesc})` : ""}`, quantity: 1, unitPrice: r2(fuelAmount), total: r2(fuelAmount) });
        }
      }

      // Extract damage
      const damageLine = noteLines.find(l => l.startsWith("Damage costs:"));
      if (damageLine) {
        const damageMatch = damageLine.match(/Damage costs:\s*([\d.]+)/);
        const damageAmount = damageMatch ? parseFloat(damageMatch[1]) : 0;
        if (damageAmount > 0) {
          lineItems.push({ description: "Damage Costs", quantity: 1, unitPrice: r2(damageAmount), total: r2(damageAmount) });
        }
      }

      // Extract extra charges
      const extraChargeLine = noteLines.find(l => l.startsWith("Extra charges total:"));
      if (extraChargeLine) {
        const extraMatch = extraChargeLine.match(/Extra charges total:\s*([\d.]+)/);
        const extraAmount = extraMatch ? parseFloat(extraMatch[1]) : 0;
        if (extraAmount > 0) {
          lineItems.push({ description: "Extra Charges", quantity: 1, unitPrice: r2(extraAmount), total: r2(extraAmount) });
        }
      }

      // Extract surcharge
      const surchargeLine = noteLines.find(l => l.match(/surcharge.*:\s*[\d.]+/) && !l.startsWith("Fuel"));
      if (surchargeLine) {
        const surchargeMatch = surchargeLine.match(/(.*?):\s*([\d.]+)/);
        if (surchargeMatch) {
          const surchargeAmount = parseFloat(surchargeMatch[2]);
          if (surchargeAmount > 0) {
            lineItems.push({ description: surchargeMatch[1].trim(), quantity: 1, unitPrice: r2(surchargeAmount), total: r2(surchargeAmount) });
          }
        }
      }

      // If still no items, use subtotal as generic charge
      if (lineItems.length === 0 && invoice.subtotal > 0) {
        lineItems.push({ description: "Return Charges", quantity: 1, unitPrice: r2(invoice.subtotal), total: r2(invoice.subtotal) });
      }
    }
  } else if (invoice.invoice_type === "rental" && reservation) {
    const start = new Date(reservation.start_date);
    const end = new Date(reservation.end_date);
    const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
    const dailyRate = reservation.daily_rate || 0;

    lineItems.push({
      description: "Daily Car Rental Rate",
      quantity: days,
      unitPrice: dailyRate,
      total: days * dailyRate,
    });

    if (tieredDiscountAmount > 0 && tieredDiscountLabel) {
      lineItems.push({
        description: tieredDiscountLabel,
        quantity: 1,
        unitPrice: -tieredDiscountAmount,
        total: -tieredDiscountAmount,
      });
    }
  } else if (invoice.invoice_type === "damage") {
    lineItems.push({
      description: "Damage Repair Costs",
      quantity: 1,
      unitPrice: invoice.subtotal,
      total: invoice.subtotal,
    });
  }

  // Add extras
  extras.forEach((extra) => lineItems.push(extra));

  // Add pickup/dropoff fees
  if (pickupFee > 0) {
    lineItems.push({
      description: `Pickup Fee${pickupLocationName ? ` (${pickupLocationName})` : ""}`,
      quantity: 1,
      unitPrice: pickupFee,
      total: pickupFee,
    });
  }
  if (dropoffFee > 0) {
    lineItems.push({
      description: `Drop-off Fee${dropoffLocationName ? ` (${dropoffLocationName})` : ""}`,
      quantity: 1,
      unitPrice: dropoffFee,
      total: dropoffFee,
    });
  }

  // Tax-inclusive display mode
  const showInclusiveBreakdown = ratesIncludeTax && taxRate > 0;

  // Line items are always shown at their GROSS (tax-inclusive) amounts.
  // Tax is extracted once from the final total, never per line item.
  let rowIndex = 0;
  lineItems.forEach((item) => {
    checkPageBreak(7);
    if (rowIndex % 2 === 1) {
      doc.setFillColor(...ROW_ALT_BG);
      doc.rect(margin, y - 3.5, contentWidth, 6, "F");
    }
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    doc.text(item.description, col1X + 3, y);
    doc.text(String(item.quantity), col2X, y, { align: "center" });
    doc.text(fmt(item.unitPrice), col3X, y, { align: "center" });
    doc.text(fmt(item.total), col4X - 3, y, { align: "right" });
    y += 6;
    rowIndex++;
  });

  // Thin line before totals
  y += 2;
  drawLine(y, 0.3);
  y += 6;

  // ── TOTALS ─────────────────────────────────────────────────
  const totalsLabelX = col3X - 10;

  if (showInclusiveBreakdown) {
    // Inclusive mode: extract tax from the final total, not per line item
    const fallbackInclusive = extractTaxFromInclusive(invoice.total_amount, taxRate);
    const subtotalExTax = fallbackInclusive.exTax;
    const taxDisplay = fallbackInclusive.tax;

    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...DARK_GRAY);
    doc.text("Subtotal (excl. tax)", totalsLabelX, y, { align: "right" });
    doc.setTextColor(...BLACK);
    doc.text(fmt(subtotalExTax), col4X - 3, y, { align: "right" });
    y += 6;

    doc.setTextColor(...DARK_GRAY);
    doc.text(`Tax (${taxRate}%)`, totalsLabelX, y, { align: "right" });
    doc.setTextColor(...BLACK);
    doc.text(fmt(taxDisplay), col4X - 3, y, { align: "right" });
    y += 6;

    // Discount
    if (invoice.discount_amount && invoice.discount_amount > 0) {
      doc.setTextColor(34, 139, 34);
      doc.text("Discount", totalsLabelX, y, { align: "right" });
      doc.text(`-${fmt(invoice.discount_amount)}`, col4X - 3, y, { align: "right" });
      doc.setTextColor(...BLACK);
      y += 6;
    }

    // Deposit applied (damage/settlement invoices)
    if ((invoice.invoice_type === "damage" || invoice.invoice_type === "settlement") && invoice.deposit_applied && invoice.deposit_applied > 0) {
      doc.setTextColor(34, 139, 34);
      doc.text("Deposit Applied", totalsLabelX, y, { align: "right" });
      doc.text(`-${fmt(invoice.deposit_applied)}`, col4X - 3, y, { align: "right" });
      doc.setTextColor(...BLACK);
      y += 6;
    }

    // TOTAL DUE line
    y += 1;
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(0.6);
    doc.line(totalsLabelX - 30, y, pageWidth - margin, y);
    y += 7;

    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...BLACK);
    doc.text("TOTAL (incl. tax)", totalsLabelX, y, { align: "right" });
    doc.text(fmt(invoice.total_amount), col4X - 3, y, { align: "right" });
    if (fmtDual) {
      y += 5;
      doc.setFontSize(8.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...MID_GRAY);
      doc.text(`(${fmtDual(invoice.total_amount)})`, col4X - 3, y, { align: "right" });
    }
    y += 10;
  } else {
    // Exclusive mode (original logic)
    // Subtotal
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...DARK_GRAY);
    doc.text("Subtotal", totalsLabelX, y, { align: "right" });
    doc.setTextColor(...BLACK);
    doc.text(fmt(invoice.subtotal), col4X - 3, y, { align: "right" });
    y += 6;

    // Tax — only show as additive line when exclusive
    if (invoice.tax_amount && invoice.tax_amount > 0) {
      doc.setTextColor(...DARK_GRAY);
      doc.text(`Tax${taxRate ? ` (${taxRate}%)` : ""}`, totalsLabelX, y, { align: "right" });
      doc.setTextColor(...BLACK);
      doc.text(fmt(invoice.tax_amount), col4X - 3, y, { align: "right" });
      y += 6;
    }

    // Discount
    if (invoice.discount_amount && invoice.discount_amount > 0) {
      doc.setTextColor(34, 139, 34);
      doc.text("Discount", totalsLabelX, y, { align: "right" });
      doc.text(`-${fmt(invoice.discount_amount)}`, col4X - 3, y, { align: "right" });
      doc.setTextColor(...BLACK);
      y += 6;
    }

    // Deposit applied (damage/settlement invoices)
    if ((invoice.invoice_type === "damage" || invoice.invoice_type === "settlement") && invoice.deposit_applied && invoice.deposit_applied > 0) {
      doc.setTextColor(34, 139, 34);
      doc.text("Deposit Applied", totalsLabelX, y, { align: "right" });
      doc.text(`-${fmt(invoice.deposit_applied)}`, col4X - 3, y, { align: "right" });
      doc.setTextColor(...BLACK);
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
    doc.text(fmt(invoice.total_amount), col4X - 3, y, { align: "right" });
    if (fmtDual) {
      y += 5;
      doc.setFontSize(8.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...MID_GRAY);
      doc.text(`(${fmtDual(invoice.total_amount)})`, col4X - 3, y, { align: "right" });
    }
    y += 10;
  }

  if (invoice.invoice_type === "rental" && reservation?.deposit_amount && reservation.deposit_amount > 0) {
    y += 4;
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MID_GRAY);
    doc.text(`Security Deposit (refundable): ${fmt(reservation.deposit_amount)}`, totalsLabelX - 20, y, { align: "right" });
    y += 8;
  }

  // Downpayment section — match customer-facing template
  if (downpaymentEnabled && downpaymentAmount && downpaymentAmount > 0 && reservation?.status === "pending") {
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
    doc.text(`A downpayment of ${fmt(downpaymentAmount)} is required to confirm your reservation.`, margin + 5, y);
    y += 6;
    if (downpaymentBankName) { doc.text(`Bank Name: ${downpaymentBankName}`, margin + 5, y); y += 5; }
    if (downpaymentBankAccount) { doc.text(`Bank Account: ${downpaymentBankAccount}`, margin + 5, y); y += 5; }
    if (downpaymentBicSwift) { doc.text(`BIC/SWIFT: ${downpaymentBicSwift}`, margin + 5, y); y += 5; }
    y += 4;
  }

  // Deposit refund note (settlement invoices)
  if (invoice.invoice_type === "settlement" && invoice.notes) {
    const refundLine = invoice.notes.split("\n").find(l => l.startsWith("Deposit refunded:"));
    if (refundLine) {
      y += 4;
      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(34, 139, 34);
      doc.text(`💰 ${refundLine}`, margin, y);
      doc.setTextColor(...BLACK);
      y += 8;
    }
    const collectLine = invoice.notes.split("\n").find(l => l.startsWith("Amount collected from customer:"));
    if (collectLine) {
      y += (refundLine ? 0 : 4);
      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...DARK_GRAY);
      doc.text(`${collectLine}`, margin, y);
      doc.setTextColor(...BLACK);
      y += 8;
    }
    const dueLine = invoice.notes.split("\n").find(l => l.startsWith("Amount still due from customer:"));
    if (dueLine) {
      y += (refundLine || collectLine ? 0 : 4);
      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(180, 40, 40);
      doc.text(`⚠ ${dueLine}`, margin, y);
      doc.setTextColor(...BLACK);
      y += 8;
    }
  }

  // Payment info (paid date)
  if (invoice.payment_status === "paid") {
    y += 4;
    doc.setFontSize(8.5);
    doc.setTextColor(34, 139, 34);
    doc.setFont("helvetica", "bold");
    let paidText = "";
    if (invoice.paid_date) {
      paidText = `Date Paid: ${format(new Date(invoice.paid_date + "T00:00:00"), "MMMM d, yyyy")}`;
    } else if (invoice.paid_at) {
      paidText = `Paid on ${format(new Date(invoice.paid_at), "MMMM d, yyyy 'at' HH:mm")}`;
    } else {
      paidText = "✓ PAID";
    }
    if (invoice.payment_method) paidText += ` via ${invoice.payment_method}`;
    doc.text(paidText, margin, y);
    doc.setTextColor(...BLACK);
    y += 8;
  }

  // Notes
  if (invoice.notes) {
    y += 6;
    checkPageBreak(20);
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...DARK_GRAY);
    doc.text("NOTES", margin, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    const noteLines = doc.splitTextToSize(invoice.notes, contentWidth);
    noteLines.forEach((line: string) => {
      checkPageBreak(5);
      doc.text(line, margin, y);
      y += 4;
    });
  }

  // ── BANK DETAILS FOOTER ─────────────────────────────────────
  const hasBankDetails = downpaymentBankName || downpaymentBankAccount || downpaymentBankHolder || downpaymentBicSwift;
  if (hasBankDetails) {
    y += 8;
    const bankLines: string[] = [];
    if (downpaymentBankName) bankLines.push(`Bank: ${downpaymentBankName}`);
    if (downpaymentBankAccount) bankLines.push(`Account: ${downpaymentBankAccount}`);
    if (downpaymentBankHolder) bankLines.push(`Holder: ${downpaymentBankHolder}`);
    if (downpaymentBicSwift) bankLines.push(`BIC/SWIFT: ${downpaymentBicSwift}`);
    checkPageBreak(10 + bankLines.length * 4);
    drawLine(y, 0.3);
    y += 5;
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...DARK_GRAY);
    doc.text("BANK DETAILS", margin, y);
    y += 4;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MID_GRAY);
    doc.text(bankLines.join("  |  "), margin, y);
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
    `Thank you for choosing ${companyInfo.name}. Please retain this invoice for your records.`,
    pageWidth / 2,
    y,
    { align: "center" }
  );

  return doc.output("blob");
}

export async function viewInvoicePdf(data: InvoicePDFData): Promise<void> {
  // Open the window synchronously (in user click context) to avoid popup blockers
  const newWindow = window.open("", "_blank");
  const blob = await generateInvoicePdf(data);
  const url = URL.createObjectURL(blob);
  if (newWindow) {
    newWindow.location.href = url;
  } else {
    // Fallback: download if popup was still blocked
    window.location.href = url;
  }
}

export async function downloadInvoicePdf(data: InvoicePDFData, filename?: string): Promise<void> {
  const blob = await generateInvoicePdf(data);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || `invoice-${data.invoice.invoice_number}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function getInvoicePdfDataUrl(data: InvoicePDFData): Promise<string> {
  return generateInvoicePdf(data).then((blob) => URL.createObjectURL(blob));
}

// ── MERGED RENTAL PACKAGE (Invoice + Contract in one PDF) ──────────

export interface MergedPackageData {
  invoiceData: InvoicePDFData;
  contractData: ContractData;
  customTemplate?: string;
  contractNumber: string;
}

export async function generateMergedPackagePdf(data: MergedPackageData): Promise<Blob> {
  const { invoiceData, contractData, customTemplate, contractNumber } = data;
  const { invoice, companyInfo, taxRate = 0, currencyCode = "EUR", logoUrl, extras = [], dualCurrencyCode, dualCurrencyRate, pickupFee = 0, dropoffFee = 0, pickupLocationName, dropoffLocationName, downpaymentEnabled, downpaymentAmount, downpaymentBankName, downpaymentBankAccount, downpaymentBankHolder, downpaymentBicSwift, tieredDiscountAmount = 0, tieredDiscountLabel } = invoiceData;
  const fmt = (amount: number) => formatCurrencySimple(amount, currencyCode);
  const fmtDual = dualCurrencyCode && dualCurrencyRate ? (amount: number) => formatCurrencySimple(amount * dualCurrencyRate, dualCurrencyCode) : null;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const checkPageBreak = (needed: number) => {
    if (y + needed > pageHeight - 20) {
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
  const logoHeight = await addLogoToHeader(doc, logoUrl, margin, y);
  const headerStartY = y;

  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BLACK);
  doc.text(companyInfo.name, pageWidth - margin, y + 2, { align: "right" });
  y = headerStartY + 7;
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...MID_GRAY);
  const companyLines: string[] = [];
  if (companyInfo.address) companyLines.push(companyInfo.address);
  const contactParts: string[] = [];
  if (companyInfo.phone) contactParts.push(`Tel: ${companyInfo.phone}`);
  if (companyInfo.email) contactParts.push(companyInfo.email);
  if (contactParts.length > 0) companyLines.push(contactParts.join(" | "));
  const regParts: string[] = [];
  if (companyInfo.kvk) regParts.push(`KVK: ${companyInfo.kvk}`);
  if (companyInfo.cribNumber) regParts.push(`CRIB: ${companyInfo.cribNumber}`);
  if (regParts.length > 0) companyLines.push(regParts.join(" | "));
  companyLines.forEach((line) => {
    doc.text(line, pageWidth - margin, y, { align: "right" });
    y += 3.5;
  });
  y = Math.max(y, headerStartY + logoHeight + 2) + 4;

  doc.setDrawColor(...BLACK);
  doc.setLineWidth(0.8);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // ── TITLE: INVOICE & CONTRACT ──
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BLACK);
  doc.text("RENTAL INVOICE", margin, y);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...DARK_GRAY);
  doc.text(`Invoice #: ${invoice.invoice_number}`, pageWidth - margin, y - 5, { align: "right" });
  doc.text(`Date: ${format(new Date(invoice.created_at), "MMMM d, yyyy 'at' HH:mm")}`, pageWidth - margin, y, { align: "right" });
  if (invoice.due_date) {
    doc.text(`Due: ${formatReservationDateTime(invoice.due_date, "MMMM d, yyyy")}`, pageWidth - margin, y + 5, { align: "right" });
  }
  y += 10;

  drawLine(y, 0.4);
  y += 8;

  const reservation = invoice.reservations;
  const client = invoice.clients;
  const vehicle = reservation?.vehicles;
  const carModel = vehicle?.car_models;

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

  const halfWidth = contentWidth / 2;

  // ── RESERVATION SUMMARY ──
  if (reservation) {
    sectionHeading("RESERVATION SUMMARY");
    const pickupLocBase = reservation.pickup_location?.name || "—";
    const returnLocObj = reservation.return_location;
    const dropoffLocBase = returnLocObj?.name || pickupLocBase;
    const locDetails = reservation.pickup_location_details;
    const returnLocDetails = (reservation as any).return_location_details;
    const pickupSelf = (reservation.pickup_location as any)?.is_self_pickup;
    const dropoffSelf = (returnLocObj as any)?.is_self_pickup;
    const pickupLoc = [pickupLocBase, locDetails ? `/ ${locDetails}` : '', pickupSelf ? '(Self Pickup)' : ''].filter(Boolean).join(' ');
    const dropoffLoc = [dropoffLocBase, returnLocDetails ? `/ ${returnLocDetails}` : '', dropoffSelf ? '(Self Pickup)' : ''].filter(Boolean).join(' ');
    const startDate = formatReservationDateTime(new Date(reservation.start_date), "MMM d, yyyy HH:mm");
    const endDate = formatReservationDateTime(new Date(reservation.end_date), "MMM d, yyyy HH:mm");
    const locMaxWidth = halfWidth - 42 - 4;

    infoRow("Pickup Location:", pickupLoc, 0, locMaxWidth);
    doc.setFontSize(8.5); doc.setFont("helvetica", "bold"); doc.setTextColor(...MID_GRAY);
    doc.text("Start Date:", margin + halfWidth, y);
    doc.setFont("helvetica", "normal"); doc.setTextColor(...BLACK);
    doc.text(startDate, margin + halfWidth + 42, y);
    y += 5;

    infoRow("Dropoff Location:", dropoffLoc, 0, locMaxWidth);
    doc.setFontSize(8.5); doc.setFont("helvetica", "bold"); doc.setTextColor(...MID_GRAY);
    doc.text("End Date:", margin + halfWidth, y);
    doc.setFont("helvetica", "normal"); doc.setTextColor(...BLACK);
    doc.text(endDate, margin + halfWidth + 42, y);
    y += 5;

    infoRow("Reservation #:", reservation.reservation_number);
    doc.setFontSize(8.5); doc.setFont("helvetica", "bold"); doc.setTextColor(...MID_GRAY);
    doc.text("Contract #:", margin + halfWidth, y);
    doc.setFont("helvetica", "normal"); doc.setTextColor(...BLACK);
    doc.text(contractNumber, margin + halfWidth + 42, y);
    y += 8;
  }

  // ── VEHICLE INFORMATION ──
  if (vehicle || carModel) {
    sectionHeading("VEHICLE INFORMATION");
    const licensePlate = vehicle?.license_plate || "—";
    const brandModel = carModel ? `${carModel.brand} ${carModel.model}`.trim() : "—";
    infoRow("Unit / License Nr.:", licensePlate);
    doc.setFontSize(8.5); doc.setFont("helvetica", "bold"); doc.setTextColor(...MID_GRAY);
    doc.text("Brand & Model:", margin + halfWidth, y);
    doc.setFont("helvetica", "normal"); doc.setTextColor(...BLACK);
    doc.text(brandModel, margin + halfWidth + 42, y);
    y += 8;
  }

  // ── RENTER INFORMATION ──
  if (client) {
    sectionHeading("RENTER INFORMATION");
    const clientName = `${client.first_name} ${client.last_name}`.trim();
    infoRow("Name:", clientName);
    if (client.driver_license_number) {
      doc.setFontSize(8.5); doc.setFont("helvetica", "bold"); doc.setTextColor(...MID_GRAY);
      doc.text("Driver's License Nr.:", margin + halfWidth, y);
      doc.setFont("helvetica", "normal"); doc.setTextColor(...BLACK);
      doc.text(client.driver_license_number, margin + halfWidth + 42, y);
    }
    y += 5;
    if (client.date_of_birth) {
      infoRow("Date of Birth:", formatReservationDateTime(client.date_of_birth, "MMM d, yyyy"));
    }
    if (client.email) {
      doc.setFontSize(8.5); doc.setFont("helvetica", "bold"); doc.setTextColor(...MID_GRAY);
      doc.text("Email:", margin + halfWidth, y);
      doc.setFont("helvetica", "normal"); doc.setTextColor(...BLACK);
      doc.text(client.email, margin + halfWidth + 42, y);
    }
    y += 5;
    if (client.phone) infoRow("Phone:", client.phone);
    const addressParts = [client.address, client.city, client.country].filter(Boolean);
    if (addressParts.length > 0) {
      doc.setFontSize(8.5); doc.setFont("helvetica", "bold"); doc.setTextColor(...MID_GRAY);
      doc.text("Address:", margin + halfWidth, y);
      doc.setFont("helvetica", "normal"); doc.setTextColor(...BLACK);
      const addressText = addressParts.join(", ");
      const addrLines = doc.splitTextToSize(addressText, halfWidth - 44);
      addrLines.forEach((line: string, idx: number) => {
        doc.text(line, margin + halfWidth + 42, y + idx * 4);
      });
    }
    y += 10;

    // ── BILLER INFORMATION (below renter) ─────────────────────
    const hasBiller = reservation && (reservation as any).has_separate_biller;
    const billerName = (reservation as any)?.biller_name;
    const billerEmailVal = (reservation as any)?.biller_email;
    const billerAddress = (reservation as any)?.biller_address;
    if (hasBiller && billerName) {
      sectionHeading("BILLER INFORMATION");
      infoRow("Company / Name:", billerName);
      if (billerEmailVal) {
        doc.setFontSize(8.5); doc.setFont("helvetica", "bold"); doc.setTextColor(...MID_GRAY);
        doc.text("Email:", margin + halfWidth, y);
        doc.setFont("helvetica", "normal"); doc.setTextColor(...BLACK);
        doc.text(billerEmailVal, margin + halfWidth + 42, y);
      }
      y += 5;
      if (billerAddress) {
        infoRow("Address:", billerAddress);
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

  // Build line items
  const lineItems: InvoiceLineItem[] = [];
  if (reservation) {
    const start = new Date(reservation.start_date);
    const end = new Date(reservation.end_date);
    const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
    const dailyRate = reservation.daily_rate || 0;
    lineItems.push({ description: "Daily Car Rental Rate", quantity: days, unitPrice: dailyRate, total: days * dailyRate });
    if (tieredDiscountAmount > 0 && tieredDiscountLabel) {
      lineItems.push({ description: tieredDiscountLabel, quantity: 1, unitPrice: -tieredDiscountAmount, total: -tieredDiscountAmount });
    }
  }
  extras.forEach((extra) => lineItems.push(extra));
  if (pickupFee > 0) lineItems.push({ description: `Pickup Fee${pickupLocationName ? ` (${pickupLocationName})` : ""}`, quantity: 1, unitPrice: pickupFee, total: pickupFee });
  if (dropoffFee > 0) lineItems.push({ description: `Drop-off Fee${dropoffLocationName ? ` (${dropoffLocationName})` : ""}`, quantity: 1, unitPrice: dropoffFee, total: dropoffFee });

  let rowIndex = 0;
  lineItems.forEach((item) => {
    checkPageBreak(7);
    if (rowIndex % 2 === 1) {
      doc.setFillColor(...ROW_ALT_BG);
      doc.rect(margin, y - 3.5, contentWidth, 6, "F");
    }
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    doc.text(item.description, col1X + 3, y);
    doc.text(String(item.quantity), col2X, y, { align: "center" });
    doc.text(fmt(item.unitPrice), col3X, y, { align: "center" });
    doc.text(fmt(item.total), col4X - 3, y, { align: "right" });
    y += 6;
    rowIndex++;
  });

  y += 2;
  drawLine(y, 0.3);
  y += 6;

  // ── TOTALS ──
  const totalsLabelX = col3X - 10;
  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...DARK_GRAY);
  doc.text("Subtotal", totalsLabelX, y, { align: "right" });
  doc.setTextColor(...BLACK);
  doc.text(fmt(invoice.subtotal), col4X - 3, y, { align: "right" });
  y += 6;

  if (invoice.tax_amount && invoice.tax_amount > 0) {
    doc.setTextColor(...DARK_GRAY);
    doc.text(`Tax${taxRate ? ` (${taxRate}%)` : ""}`, totalsLabelX, y, { align: "right" });
    doc.setTextColor(...BLACK);
    doc.text(fmt(invoice.tax_amount), col4X - 3, y, { align: "right" });
    y += 6;
  }

  if (invoice.discount_amount && invoice.discount_amount > 0) {
    doc.setTextColor(34, 139, 34);
    doc.text("Discount", totalsLabelX, y, { align: "right" });
    doc.text(`-${fmt(invoice.discount_amount)}`, col4X - 3, y, { align: "right" });
    doc.setTextColor(...BLACK);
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
  doc.text(fmt(invoice.total_amount), col4X - 3, y, { align: "right" });
  if (fmtDual) {
    y += 5;
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MID_GRAY);
    doc.text(`(${fmtDual(invoice.total_amount)})`, col4X - 3, y, { align: "right" });
  }
  y += 10;

  // Payment status
  if (invoice.payment_status === "paid") {
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(22, 101, 52);
    doc.text("✓ PAID IN FULL", totalsLabelX, y, { align: "right" });
    y += 8;
  } else {
    const amountPaid = invoice.amount_paid || 0;
    if (amountPaid > 0) {
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(34, 139, 34);
      doc.text("Amount Paid:", totalsLabelX, y, { align: "right" });
      doc.text(fmt(amountPaid), col4X - 3, y, { align: "right" });
      y += 6;
      const remainingBalance = Math.max(0, invoice.total_amount - amountPaid);
      if (remainingBalance > 0) {
        doc.setTextColor(180, 40, 40);
        doc.setFont("helvetica", "bold");
        doc.text("Balance Due:", totalsLabelX, y, { align: "right" });
        doc.text(fmt(remainingBalance), col4X - 3, y, { align: "right" });
        doc.setTextColor(...BLACK);
        y += 6;
      }
    }
  }

  // Security deposit
  if (reservation?.deposit_amount && reservation.deposit_amount > 0) {
    y += 4;
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MID_GRAY);
    doc.text(`Security Deposit (refundable): ${fmt(reservation.deposit_amount)}`, totalsLabelX - 20, y, { align: "right" });
    y += 8;
  }

  // Downpayment
  if (downpaymentEnabled && downpaymentAmount && downpaymentAmount > 0 && reservation?.status === "pending") {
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
    doc.text(`A downpayment of ${fmt(downpaymentAmount)} is required to confirm your reservation.`, margin + 5, y);
    y += 6;
    if (downpaymentBankName) { doc.text(`Bank Name: ${downpaymentBankName}`, margin + 5, y); y += 5; }
    if (downpaymentBankAccount) { doc.text(`Bank Account: ${downpaymentBankAccount}`, margin + 5, y); y += 5; }
    if (downpaymentBicSwift) { doc.text(`BIC/SWIFT: ${downpaymentBicSwift}`, margin + 5, y); y += 5; }
    y += 4;
  }

  // ── BANK DETAILS FOOTER ─────────────────────────────────────
  const hasBankDetailsMerged = downpaymentBankName || downpaymentBankAccount || downpaymentBankHolder || downpaymentBicSwift;
  if (hasBankDetailsMerged) {
    y += 8;
    const bankLines: string[] = [];
    if (downpaymentBankName) bankLines.push(`Bank: ${downpaymentBankName}`);
    if (downpaymentBankAccount) bankLines.push(`Account: ${downpaymentBankAccount}`);
    if (downpaymentBankHolder) bankLines.push(`Holder: ${downpaymentBankHolder}`);
    if (downpaymentBicSwift) bankLines.push(`BIC/SWIFT: ${downpaymentBicSwift}`);
    checkPageBreak(10 + bankLines.length * 4);
    drawLine(y, 0.3);
    y += 5;
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...DARK_GRAY);
    doc.text("BANK DETAILS", margin, y);
    y += 4;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MID_GRAY);
    doc.text(bankLines.join("  |  "), margin, y);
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
  doc.text(`Thank you for choosing ${companyInfo.name}. Please retain this document for your records.`, pageWidth / 2, y, { align: "center" });

  // ══════════════════════════════════════════════════════════════
  // PAGE 2+: CONTRACT
  // ══════════════════════════════════════════════════════════════
  doc.addPage();
  y = margin;

  const contractLogoHeight = await addLogoToHeader(doc, logoUrl, margin, y);
  if (contractLogoHeight > 0) y += contractLogoHeight + 5;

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
  doc.text(`Contract: ${contractNumber}`, margin, y);
  doc.text(`Reservation: ${reservation?.reservation_number || ""}`, pageWidth - margin, y, { align: "right" });
  y += 10;

  // Render contract content
  if (customTemplate) {
    const processedText = processContractTemplate(customTemplate, contractData);
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(51, 51, 51);

    const contractCheckPageBreak = (needed: number) => {
      if (y + needed > pageHeight - margin) {
        doc.addPage();
        y = margin;
      }
    };

    if (/<[a-z][\s\S]*>/i.test(processedText)) {
      y = await renderHtmlToPdf({ pdf: doc, y, margin, contentWidth }, processedText);
    } else {
      const paragraphs = processedText.split("\n");
      for (const paragraph of paragraphs) {
        const trimmed = paragraph.trim();
        if (trimmed === "") { y += 4; continue; }
        const isHeading = trimmed === trimmed.toUpperCase() && trimmed.length > 2 && trimmed.length < 60;
        if (isHeading) {
          contractCheckPageBreak(14);
          y += 4;
          doc.setFontSize(12);
          doc.setFont("helvetica", "bold");
          doc.text(trimmed, margin, y);
          y += 8;
          doc.setFontSize(10);
          doc.setFont("helvetica", "normal");
        } else {
          const lines = doc.splitTextToSize(trimmed, contentWidth);
          contractCheckPageBreak(lines.length * 5);
          doc.text(lines, margin, y);
          y += lines.length * 5 + 2;
        }
      }
    }
  } else {
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(51, 51, 51);
    const basicText = `This agreement is between ${contractData.clientName} and ${companyInfo.name || "the rental company"}.`;
    doc.text(doc.splitTextToSize(basicText, contentWidth), margin, y);
    y += 10;
  }

  return doc.output("blob");
}

// ── STANDALONE CONTRACT PDF (same layout as merged package contract pages) ──

export interface ContractOnlyPdfData {
  contractData: ContractData;
  customTemplate?: string;
  contractNumber: string;
  reservationNumber?: string;
  companyInfo: { name: string; address?: string; phone?: string; email?: string };
  logoUrl?: string;
  currencyCode?: string;
}

export async function generateContractOnlyPdf(data: ContractOnlyPdfData): Promise<Blob> {
  const { contractData, customTemplate, contractNumber, reservationNumber, companyInfo, logoUrl } = data;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  // Logo
  const logoHeight = await addLogoToHeader(doc, logoUrl, margin, y);
  if (logoHeight > 0) y += logoHeight + 5;

  // Title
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
  doc.text(`Contract: ${contractNumber}`, margin, y);
  if (reservationNumber) doc.text(`Reservation: ${reservationNumber}`, pageWidth - margin, y, { align: "right" });
  y += 10;

  const contractCheckPageBreak = (needed: number) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  if (customTemplate) {
    const processedText = processContractTemplate(customTemplate, contractData);
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(51, 51, 51);

    if (/<[a-z][\s\S]*>/i.test(processedText)) {
      y = await renderHtmlToPdf({ pdf: doc, y, margin, contentWidth }, processedText);
    } else {
      const paragraphs = processedText.split("\n");
      for (const paragraph of paragraphs) {
        const trimmed = paragraph.trim();
        if (trimmed === "") { y += 4; continue; }
        const isHeading = trimmed === trimmed.toUpperCase() && trimmed.length > 2 && trimmed.length < 60;
        if (isHeading) {
          contractCheckPageBreak(14);
          y += 4;
          doc.setFontSize(12);
          doc.setFont("helvetica", "bold");
          doc.text(trimmed, margin, y);
          y += 8;
          doc.setFontSize(10);
          doc.setFont("helvetica", "normal");
        } else {
          const lines = doc.splitTextToSize(trimmed, contentWidth);
          contractCheckPageBreak(lines.length * 5);
          doc.text(lines, margin, y);
          y += lines.length * 5 + 2;
        }
      }
    }
  } else {
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(51, 51, 51);
    const basicText = `This agreement is between ${contractData.clientName} and ${companyInfo.name || "the rental company"}.`;
    doc.text(doc.splitTextToSize(basicText, contentWidth), margin, y);
    y += 10;
  }

  return doc.output("blob");
}

export async function viewContractOnlyPdf(data: ContractOnlyPdfData): Promise<void> {
  const newWindow = window.open("", "_blank");
  const blob = await generateContractOnlyPdf(data);
  const url = URL.createObjectURL(blob);
  if (newWindow) { newWindow.location.href = url; } else { window.location.href = url; }
}

export async function downloadContractOnlyPdf(data: ContractOnlyPdfData, filename?: string): Promise<void> {
  const blob = await generateContractOnlyPdf(data);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || `Contract-${data.contractNumber}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function viewMergedPackagePdf(data: MergedPackageData): Promise<void> {
  const newWindow = window.open("", "_blank");
  const blob = await generateMergedPackagePdf(data);
  const url = URL.createObjectURL(blob);
  if (newWindow) {
    newWindow.location.href = url;
  } else {
    window.location.href = url;
  }
}

export async function downloadMergedPackagePdf(data: MergedPackageData, filename?: string): Promise<void> {
  const blob = await generateMergedPackagePdf(data);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || `Rental-Package-${data.invoiceData.invoice.invoice_number}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
