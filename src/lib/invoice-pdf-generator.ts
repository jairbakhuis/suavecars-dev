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
  paidAt?: string | null;
  isReference?: boolean;
  referenceNote?: string;
  isTaxable?: boolean;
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
  /** Rental invoice reference for settlement — shows as reference-only row */
  rentalInvoiceRef?: {
    invoiceNumber: string;
    dailyRate: number;
    days: number;
    total: number;
    paidAt?: string | null;
  } | null;
}

// Color constants — neutral palette
const BLACK = [33, 33, 33] as const;
const DARK_GRAY = [68, 68, 68] as const;
const MID_GRAY = [120, 120, 120] as const;
const LIGHT_GRAY = [200, 200, 200] as const;
const TABLE_HEADER_BG = [240, 240, 240] as const;
const ROW_ALT_BG = [248, 248, 248] as const;

export async function generateInvoicePdf(data: InvoicePDFData): Promise<Blob> {
  const { invoice, companyInfo, taxRate = 0, ratesIncludeTax = false, currencyCode = "EUR", logoUrl, extras = [], dualCurrencyCode, dualCurrencyRate, pickupFee = 0, dropoffFee = 0, pickupLocationName, dropoffLocationName, downpaymentEnabled, downpaymentAmount, downpaymentBankName, downpaymentBankAccount, downpaymentBankHolder, downpaymentBicSwift, tieredDiscountAmount = 0, tieredDiscountLabel, billingOrganisation, paymentRecords = [], inspections = [], invoiceItems = [], rentalInvoiceRef } = data;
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
  const titleText = invoice.invoice_type === "settlement" ? "FINAL SETTLEMENT" : invoice.invoice_type === "damage" ? "DAMAGE INVOICE" : invoice.invoice_type === "sale" ? "SALE INVOICE" : invoice.invoice_type === "fuel" ? "FUEL INVOICE" : "RENTAL INVOICE";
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
  // Due date logic: paid/partial → no due date; only pending/unpaid shows due date
  const isPaid = invoice.payment_status === "paid";
  const isPartial = invoice.payment_status === "partial";
  if (isPaid) {
    doc.setTextColor(34, 139, 34);
    doc.setFont("helvetica", "bold");
    doc.text("PAID ✓", pageWidth - margin, y + 5, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...DARK_GRAY);
  } else if (isPartial) {
    doc.setTextColor(200, 130, 0);
    doc.setFont("helvetica", "bold");
    doc.text("PARTIALLY PAID", pageWidth - margin, y + 5, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...DARK_GRAY);
  } else if (invoice.due_date) {
    doc.text(`Due: ${formatReservationDateTime(invoice.due_date!, "MMMM d, yyyy")}`, pageWidth - margin, y + 5, { align: "right" });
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
  sectionHeading("CHARGE & PAYMENT BREAKDOWN");

  const isSettlement = invoice.invoice_type === "settlement";

  // Table columns — settlement gets extra Paid On + Status columns
  const col1X = margin; // Description
  const col2X = margin + contentWidth * (isSettlement ? 0.40 : 0.55); // QTY
  const col3X = margin + contentWidth * (isSettlement ? 0.50 : 0.68); // Unit Price
  const col4X = isSettlement ? margin + contentWidth * 0.62 : pageWidth - margin; // Amount
  const col5X = isSettlement ? margin + contentWidth * 0.76 : 0; // Paid On
  const col6X = isSettlement ? pageWidth - margin : 0; // Status

  // Table header
  doc.setFillColor(...TABLE_HEADER_BG);
  doc.rect(margin, y - 4, contentWidth, 8, "F");
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...DARK_GRAY);
  doc.text("Description", col1X + 3, y);
  doc.text("QTY", col2X, y, { align: "center" });
  doc.text("Unit Price", col3X, y, { align: "center" });
  doc.text("Amount", isSettlement ? (col4X + 5) : (col4X - 3), y, { align: isSettlement ? "center" : "right" });
  if (isSettlement) {
    doc.text("Paid On", col5X, y, { align: "center" });
    doc.text("Status", col6X - 3, y, { align: "right" });
  }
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
          paidAt: item.paid_at || null,
          isTaxable: item.is_taxable ?? (item.line_type === "rental" || item.line_type === "extra"),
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
    // Prefer stored invoice_items as source of truth (kept in sync on every edit).
    // Fall back to recomputing from reservation only if no items have been written yet.
    const rentalItems = invoiceItems.filter(i => i.line_type !== "tax" && i.line_type !== "deposit");
    if (rentalItems.length > 0) {
      rentalItems.forEach(item => {
        const desc = (item.description || "Charge").replace(/→/g, "to").replace(/×/g, "x");
        lineItems.push({
          description: desc,
          quantity: item.quantity,
          unitPrice: r2(item.unit_amount),
          total: r2(item.total_amount),
          isTaxable: item.is_taxable ?? (item.line_type === "rental" || item.line_type === "extra"),
        });
      });
    } else {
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

      // Add extras + pickup/dropoff fees from props ONLY in fallback mode
      // (when items exist they already include these)
      extras.forEach((extra) => lineItems.push(extra));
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
    }
  } else if (invoice.invoice_type === "damage") {
    lineItems.push({
      description: "Damage Repair Costs",
      quantity: 1,
      unitPrice: invoice.subtotal,
      total: invoice.subtotal,
    });

    // Damage invoices: keep legacy behavior of appending extras + fees
    extras.forEach((extra) => lineItems.push(extra));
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
  } else {
    // Settlement & other types: still append extras + fees as before (above branches handle their own)
    extras.forEach((extra) => lineItems.push(extra));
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
  }

  // Tax-inclusive display mode
  const showInclusiveBreakdown = ratesIncludeTax && taxRate > 0;

  // ── Settlement: Rental reference row (paid at pickup) ──────
  const hasRentalRef = isSettlement && rentalInvoiceRef && !lineItems.some(i => i.description.toLowerCase().includes("vehicle rental"));
  if (hasRentalRef && rentalInvoiceRef) {
    checkPageBreak(14);
    doc.setFontSize(7.5);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(...MID_GRAY);
    doc.text("For reference -- paid at pickup", col1X + 3, y);
    y += 5;

    doc.setFillColor(245, 245, 245);
    doc.rect(margin, y - 3.5, contentWidth, 6, "F");
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MID_GRAY);
    const refDesc = `Vehicle Rental (${rentalInvoiceRef.days} day${rentalInvoiceRef.days !== 1 ? "s" : ""} x ${fmt(rentalInvoiceRef.dailyRate)}/day)`;
    doc.text(refDesc, col1X + 3, y);
    doc.text("--", col2X, y, { align: "center" });
    doc.text(fmt(rentalInvoiceRef.total), isSettlement ? (col4X + 5) : (col4X - 3), y, { align: isSettlement ? "center" : "right" });
    // Paid On column: show paid date or "At pickup" in grey italic
    doc.setFont("helvetica", "italic");
    doc.setTextColor(...MID_GRAY);
    if (rentalInvoiceRef.paidAt) {
      doc.text(format(new Date(rentalInvoiceRef.paidAt + "T00:00:00"), "MMM d, yyyy"), col5X, y, { align: "center" });
    } else {
      doc.text("At pickup", col5X, y, { align: "center" });
    }
    // Status column
    doc.setTextColor(34, 139, 34);
    doc.setFont("helvetica", "bold");
    doc.text("PAID", col6X - 3, y, { align: "right" });
    // Reference note below the row
    doc.setFont("helvetica", "italic");
    doc.setTextColor(...MID_GRAY);
    doc.setFontSize(7);
    y += 4.5;
    doc.text(`via ${rentalInvoiceRef.invoiceNumber}`, col5X, y, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    y += 5;

    drawLine(y, 0.2);
    y += 4;

    doc.setFontSize(7.5);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(...MID_GRAY);
    doc.text("Additional charges at return", col1X + 3, y);
    y += 5;
  }

  // Line items are always shown at their GROSS (tax-inclusive) amounts.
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
    doc.text(fmt(item.total), isSettlement ? (col4X + 5) : (col4X - 3), y, { align: isSettlement ? "center" : "right" });

    // Settlement: show paid date and status per line item
    if (isSettlement) {
      if (item.paidAt) {
        doc.setTextColor(34, 139, 34);
        doc.text(format(new Date(item.paidAt + "T00:00:00"), "MMM d, yyyy"), col5X, y, { align: "center" });
        doc.setFont("helvetica", "bold");
        doc.text("PAID", col6X - 3, y, { align: "right" });
        doc.setFont("helvetica", "normal");
      } else {
        doc.setTextColor(200, 130, 0);
        doc.text("--", col5X, y, { align: "center" });
        doc.setFont("helvetica", "bold");
        doc.text("OUTSTANDING", col6X - 3, y, { align: "right" });
        doc.setFont("helvetica", "normal");
      }
      doc.setTextColor(...BLACK);
    }

    y += 6;
    rowIndex++;
  });

  // Thin line before totals
  y += 2;
  drawLine(y, 0.3);
  y += 6;

  // ── TOTALS ─────────────────────────────────────────────────
  const totalsLabelX = col3X - 10;

  // Settlement line items always contain tax-inclusive amounts because the rental balance
  // is carried forward from rentalInvoice.total_amount (which includes tax in both modes).
  // So settlements always use inclusive extraction for the tax breakdown display.
  const useInclusiveExtraction = isSettlement ? (taxRate > 0) : showInclusiveBreakdown;

  if (isSettlement && taxRate > 0 && lineItems.length > 0) {
    // Settlement-specific: compute tax only on taxable line items (rental/extras)
    const inclTotal = r2(lineItems.reduce((sum, item) => sum + item.total, 0));
    const taxableTotal = r2(lineItems.filter(item => item.isTaxable !== false).reduce((sum, item) => sum + item.total, 0));
    const extracted = extractTaxFromInclusive(taxableTotal, taxRate);

    doc.setFontSize(8.5);

    // Show line items subtotal (the sum the customer sees) first
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...DARK_GRAY);
    doc.text("Subtotal", totalsLabelX, y, { align: "right" });
    doc.setTextColor(...BLACK);
    doc.text(fmt(inclTotal), col4X - 3, y, { align: "right" });
    y += 6;

    // Discount
    if (invoice.discount_amount && invoice.discount_amount > 0) {
      doc.setTextColor(34, 139, 34);
      doc.text("Discount", totalsLabelX, y, { align: "right" });
      doc.text(`-${fmt(invoice.discount_amount)}`, col4X - 3, y, { align: "right" });
      doc.setTextColor(...BLACK);
      y += 6;
    }

    // Deposit applied
    if (invoice.deposit_applied && invoice.deposit_applied > 0) {
      doc.setTextColor(34, 139, 34);
      doc.text("Deposit Applied", totalsLabelX, y, { align: "right" });
      doc.text(`-${fmt(invoice.deposit_applied)}`, col4X - 3, y, { align: "right" });
      doc.setTextColor(...BLACK);
      y += 6;
    }

    // Tax breakdown (informational, extracted from taxable items only)
    doc.setTextColor(...MID_GRAY);
    doc.setFont("helvetica", "italic");
    const settleTaxDualStr = fmtDual ? ` (${fmtDual(extracted.tax)})` : "";
    doc.text(`Incl. ${fmt(extracted.tax)}${settleTaxDualStr} tax (${taxRate}% on rental)`, totalsLabelX, y, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    y += 6;

    // TOTAL line
    y += 1;
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(0.6);
    doc.line(totalsLabelX - 30, y, pageWidth - margin, y);
    y += 7;

    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...BLACK);
    doc.text("TOTAL", totalsLabelX, y, { align: "right" });
    doc.text(fmt(inclTotal), col4X - 3, y, { align: "right" });
    if (fmtDual) {
      y += 5;
      doc.setFontSize(8.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...MID_GRAY);
      doc.text(`(${fmtDual(inclTotal)})`, col4X - 3, y, { align: "right" });
    }
    y += 10;
  } else if (showInclusiveBreakdown) {
    // Non-settlement inclusive mode — show gross subtotal, then total, then tax as informational
    const storedTax = invoice.tax_amount && invoice.tax_amount > 0 ? r2(invoice.tax_amount) : null;
    const fallbackInclusive = extractTaxFromInclusive(invoice.total_amount, taxRate);
    const taxDisplay = storedTax !== null ? storedTax : fallbackInclusive.tax;

    doc.setFontSize(8.5);

    // Subtotal (sum of line items at gross, excluding discount line items)
    const grossLineItemTotal = r2(lineItems.filter(item => item.total >= 0).reduce((sum, item) => sum + item.total, 0));
    const lineItemDiscountTotal = r2(Math.abs(lineItems.filter(item => item.total < 0).reduce((sum, item) => sum + item.total, 0)));
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...DARK_GRAY);
    doc.text("Subtotal", totalsLabelX, y, { align: "right" });
    doc.setTextColor(...BLACK);
    doc.text(fmt(grossLineItemTotal), col4X - 3, y, { align: "right" });
    y += 6;

    // Tiered discount (from negative line items like weekly/monthly discount)
    if (lineItemDiscountTotal > 0) {
      doc.setTextColor(34, 139, 34);
      doc.text(tieredDiscountLabel || "Discount", totalsLabelX, y, { align: "right" });
      doc.text(`-${fmt(lineItemDiscountTotal)}`, col4X - 3, y, { align: "right" });
      doc.setTextColor(...BLACK);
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

    // Deposit applied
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
    doc.text("TOTAL", totalsLabelX, y, { align: "right" });
    doc.text(fmt(invoice.total_amount), col4X - 3, y, { align: "right" });
    if (fmtDual) {
      y += 5;
      doc.setFontSize(8.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...MID_GRAY);
      doc.text(`(${fmtDual(invoice.total_amount)})`, col4X - 3, y, { align: "right" });
    }
    y += 5;

    // Tax informational line (below total)
    doc.setFontSize(8);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(...MID_GRAY);
    const taxDualStr = fmtDual ? ` (${fmtDual(taxDisplay)})` : "";
    doc.text(`Incl. ${fmt(taxDisplay)}${taxDualStr} tax (${taxRate}%)`, totalsLabelX, y, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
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

  // ── SETTLEMENT: Payment Summary + Vehicle Condition ────────
  if (invoice.invoice_type === "settlement") {
    // PAYMENT SUMMARY
    if (paymentRecords.length > 0 || (invoice.amount_paid && invoice.amount_paid > 0)) {
      y += 4;
      sectionHeading("PAYMENT SUMMARY");

      // Header
      doc.setFillColor(...TABLE_HEADER_BG);
      doc.rect(margin, y - 4, contentWidth, 8, "F");
      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...DARK_GRAY);
      doc.text("Date", col1X + 3, y);
      doc.text("Method", col2X - 20, y);
      doc.text("Amount", col4X - 3, y, { align: "right" });
      y += 7;

      // Build combined payment rows: actual payment records (or fallback) + deposit applied
      const paymentRows: { date: string; method: string; amount: number }[] = [];

      if (paymentRecords.length > 0) {
        paymentRecords.forEach((pr) => {
          paymentRows.push({
            date: pr.payment_date ? format(new Date(pr.payment_date + "T00:00:00"), "MMM d, yyyy") : "—",
            method: pr.payment_method || "—",
            amount: Number(pr.amount) || 0,
          });
        });
      } else if (invoice.amount_paid && invoice.amount_paid > 0) {
        // Fallback: show amount_paid as single row (exclude deposit portion)
        const depositApplied = Number(invoice.deposit_applied || 0);
        const cashPortion = Math.max(0, Number(invoice.amount_paid) - depositApplied);
        if (cashPortion > 0.005) {
          paymentRows.push({
            date: invoice.paid_date
              ? format(new Date(invoice.paid_date + "T00:00:00"), "MMM d, yyyy")
              : "—",
            method: invoice.payment_method || "—",
            amount: cashPortion,
          });
        }
      }

      // Add deposit applied as a separate payment line
      const depositAppliedAmount = Number(invoice.deposit_applied || 0);
      if (depositAppliedAmount > 0.005) {
        paymentRows.push({
          date: invoice.paid_date
            ? format(new Date(invoice.paid_date + "T00:00:00"), "MMM d, yyyy")
            : "—",
          method: "Security Deposit",
          amount: depositAppliedAmount,
        });
      }

      // Render payment rows
      paymentRows.forEach((row, idx) => {
        checkPageBreak(7);
        if (idx % 2 === 1) {
          doc.setFillColor(...ROW_ALT_BG);
          doc.rect(margin, y - 3.5, contentWidth, 6, "F");
        }
        doc.setFontSize(8.5);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(...BLACK);
        doc.text(row.date, col1X + 3, y);
        doc.text(row.method, col2X - 20, y);
        doc.text(fmt(row.amount), col4X - 3, y, { align: "right" });
        y += 6;
      });

      y += 2;
      drawLine(y, 0.3);
      y += 6;

      // Use cents-based arithmetic to avoid floating point issues
      const toCents = (n: number | string | null | undefined) => Math.round(Number(n || 0) * 100);
      const depositAppliedCents = toCents(invoice.deposit_applied);
      const cashPaidCents = paymentRecords.length > 0
        ? paymentRecords.reduce((s, pr) => s + toCents(pr.amount), 0)
        : Math.max(0, toCents(invoice.amount_paid) - depositAppliedCents);
      const totalPaidCents = cashPaidCents + depositAppliedCents;
      const totalPaid = totalPaidCents / 100;

      // Use line-item-derived total (same as totals section) instead of stored total_amount
      // For settlements with deposit, the gross total includes deposit-covered charges
      const settlementTotalCents = lineItems.length > 0
        ? Math.round(lineItems.reduce((sum, item) => sum + item.total, 0) * 100)
        : toCents(invoice.total_amount) + depositAppliedCents;

      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...BLACK);
      doc.text("Total Paid", totalsLabelX, y, { align: "right" });
      doc.text(fmt(totalPaid), col4X - 3, y, { align: "right" });
      y += 6;

      // Outstanding balance — derived from line-item total, not stored total_amount
      const outstandingCents = Math.max(0, settlementTotalCents - totalPaidCents);
      const outstanding = outstandingCents / 100;
      if (outstandingCents <= 1) { // ≤ 1 cent tolerance
        doc.setTextColor(34, 139, 34);
        doc.text("Outstanding Balance", totalsLabelX, y, { align: "right" });
        doc.text(fmt(0), col4X - 3, y, { align: "right" });
        y += 6;
        doc.setFontSize(8.5);
        doc.text("Fully settled", col4X - 3, y, { align: "right" });
        doc.setTextColor(...BLACK);
      } else {
        doc.setTextColor(180, 100, 20); // amber/orange
        doc.text("Outstanding Balance", totalsLabelX, y, { align: "right" });
        doc.text(fmt(outstanding), col4X - 3, y, { align: "right" });
        if (fmtDual) {
          y += 4;
          doc.setFontSize(7.5);
          doc.setFont("helvetica", "normal");
          doc.setTextColor(...MID_GRAY);
          doc.text(`(${fmtDual(outstanding)})`, col4X - 3, y, { align: "right" });
        }
        doc.setTextColor(...BLACK);
      }
      y += 10;
    }

    // VEHICLE CONDITION — only if inspections exist
    const pickupInsp = inspections.find(i => i.inspection_type === "pickup" || i.inspection_type === "check_out");
    const returnInsp = inspections.find(i => i.inspection_type === "return" || i.inspection_type === "check_in");

    if (pickupInsp && returnInsp) {
      checkPageBreak(60);
      sectionHeading("VEHICLE CONDITION");

      const condCol1 = margin + 42; // label width
      const condCol2 = margin + 42 + 60; // Pickup column
      const condCol3 = margin + 42 + 120; // Return column

      // Header row
      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...MID_GRAY);
      doc.text("PICKUP", condCol2, y, { align: "center" });
      doc.text("RETURN", condCol3, y, { align: "center" });
      y += 6;

      const condRow = (label: string, pickupVal: string, returnVal: string) => {
        checkPageBreak(6);
        doc.setFontSize(8.5);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(...MID_GRAY);
        doc.text(label, margin, y);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(...BLACK);
        doc.text(pickupVal, condCol2, y, { align: "center" });
        doc.text(returnVal, condCol3, y, { align: "center" });
        y += 5.5;
      };

      // Format fuel level labels
      const fuelLabel = (level: string) => {
        const fuelMap: Record<string, string> = {
          empty: "Empty", two_eighths: "2/8", quarter: "1/4", three_eighths: "3/8",
          half: "1/2", four_eighths: "4/8", five_eighths: "5/8", three_quarters: "3/4",
          six_eighths: "6/8", seven_eighths: "7/8", full: "Full",
        };
        return fuelMap[level] || level;
      };

      condRow("Date/Time:", format(new Date(pickupInsp.inspected_at), "MMM d, yyyy HH:mm"), format(new Date(returnInsp.inspected_at), "MMM d, yyyy HH:mm"));
      condRow("Mileage:", `${pickupInsp.mileage.toLocaleString()} km`, `${returnInsp.mileage.toLocaleString()} km`);
      condRow("Fuel Level:", fuelLabel(pickupInsp.fuel_level), fuelLabel(returnInsp.fuel_level));
      condRow("Exterior:", pickupInsp.exterior_condition || "—", returnInsp.exterior_condition || "—");
      condRow("Interior:", pickupInsp.interior_condition || "—", returnInsp.interior_condition || "—");

      // Summary stats
      y += 2;
      const kmDriven = returnInsp.mileage - pickupInsp.mileage;
      if (kmDriven < 0) {
        // Warning: return mileage lower than pickup
        doc.setFontSize(8);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(200, 130, 0);
        doc.text("⚠ Return mileage appears lower than pickup mileage. Please verify inspection data.", margin, y);
        doc.setTextColor(...BLACK);
        doc.setFont("helvetica", "normal");
        y += 5.5;
      } else if (kmDriven > 0) {
        doc.setFontSize(8.5);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(...MID_GRAY);
        doc.text("KM Driven:", margin, y);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(...BLACK);
        doc.text(`${kmDriven.toLocaleString()} km`, margin + 42, y);
        y += 5.5;
      }

      if (pickupInsp.fuel_level !== returnInsp.fuel_level) {
        const fuelDiff = fuelLabel(pickupInsp.fuel_level) + " to " + fuelLabel(returnInsp.fuel_level);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(...MID_GRAY);
        doc.text("Fuel Difference:", margin, y);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(...BLACK);
        doc.text(fuelDiff, margin + 42, y);
        y += 5.5;
      }

      // Notes from return inspection
      if (returnInsp.notes) {
        y += 2;
        doc.setFont("helvetica", "bold");
        doc.setTextColor(...MID_GRAY);
        doc.text("Notes:", margin, y);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(...BLACK);
        const noteTextLines = doc.splitTextToSize(returnInsp.notes, contentWidth - 42);
        noteTextLines.forEach((line: string, idx: number) => {
          doc.text(line, margin + 42, y + idx * 4);
        });
        y += noteTextLines.length * 4;
      }

      y += 8;
    }

    // Deposit info for settlement
    const depositNotes = (invoice.notes || "").split("\n");
    const depositRefundLine = depositNotes.find(l => l.startsWith("Deposit refunded:"));
    if (depositRefundLine) {
      checkPageBreak(10);
      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(34, 139, 34);
      const refundMatch = depositRefundLine.match(/:\s*([\d.]+)/);
      const refundAmt = refundMatch ? r2(parseFloat(refundMatch[1])) : 0;
      if (refundAmt > 0) {
        doc.text(`Deposit Refunded: ${fmt(refundAmt)}`, margin, y);
        if (fmtDual) {
          doc.setFontSize(7.5);
          doc.setFont("helvetica", "normal");
          doc.setTextColor(...MID_GRAY);
          doc.text(`(${fmtDual(refundAmt)})`, margin + doc.getTextWidth(`Deposit Refunded: ${fmt(refundAmt)}`) + 4, y);
        }
        y += 8;
      }
      doc.setTextColor(...BLACK);
    }
  } else {
    // Non-settlement: existing payment info + notes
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
        paidText = "PAID";
      }
      if (invoice.payment_method) paidText += ` via ${invoice.payment_method}`;
      doc.text(paidText, margin, y);
      doc.setTextColor(...BLACK);
      y += 8;
    }

    // Notes (only for non-settlement invoices)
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
      const noteDisplayLines = doc.splitTextToSize(invoice.notes, contentWidth);
      noteDisplayLines.forEach((line: string) => {
        checkPageBreak(5);
        doc.text(line, margin, y);
        y += 4;
      });
    }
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

// ── BALANCE STATEMENT PDF ─────────────────────────────────────────────────────

export interface BalanceStatementData {
  invoice: Invoice;
  companyInfo: {
    name: string;
    address?: string;
    phone?: string;
    email?: string;
    kvk?: string;
    cribNumber?: string;
  };
  paymentRecords: PaymentRecord[];
  depositApplied?: number;
  amountPaid: number;
  remainingBalance: number;
  effectiveTotal: number;
  currencyCode?: string;
  logoUrl?: string;
}

export async function generateBalanceStatementPdf(data: BalanceStatementData): Promise<Blob> {
  const { invoice, companyInfo, paymentRecords, depositApplied = 0, amountPaid, remainingBalance, effectiveTotal, currencyCode = "EUR", logoUrl } = data;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const fmt = (amount: number) => formatCurrencySimple(r2(amount), currencyCode);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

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
  y += 10;

  // ── TITLE ──
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BLACK);
  doc.text("BALANCE STATEMENT", margin, y);
  y += 4;

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...DARK_GRAY);
  doc.text(`Generated: ${format(new Date(), "MMMM d, yyyy")}`, pageWidth - margin, y, { align: "right" });
  y += 10;

  // ── INVOICE REFERENCE ──
  doc.setDrawColor(...LIGHT_GRAY);
  doc.setLineWidth(0.3);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  const client = invoice.clients;
  const reservation = invoice.reservations;

  const infoRow = (label: string, value: string, xOff = 0) => {
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...MID_GRAY);
    doc.text(label, margin + xOff, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BLACK);
    doc.text(value, margin + xOff + 42, y);
  };

  const halfW = contentWidth / 2;

  infoRow("Invoice #:", invoice.invoice_number);
  const invDate = (invoice as any).invoice_date
    ? format(new Date((invoice as any).invoice_date + "T00:00:00"), "MMM d, yyyy")
    : format(new Date(invoice.created_at), "MMM d, yyyy");
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...MID_GRAY);
  doc.text("Invoice Date:", margin + halfW, y);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...BLACK);
  doc.text(invDate, margin + halfW + 42, y);
  y += 5;

  if (client) {
    infoRow("Client:", `${client.first_name} ${client.last_name}`.trim());
    if (client.email) {
      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...MID_GRAY);
      doc.text("Email:", margin + halfW, y);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...BLACK);
      doc.text(client.email, margin + halfW + 42, y);
    }
    y += 5;
    if (client.phone) {
      infoRow("Phone:", client.phone);
      y += 5;
    }
    const addressParts: string[] = [];
    if (client.address) addressParts.push(client.address);
    if (client.city) addressParts.push(client.city);
    if (client.country) addressParts.push(client.country);
    if (addressParts.length > 0) {
      infoRow("Address:", addressParts.join(", "));
      y += 5;
    }
  }

  if (reservation) {
    infoRow("Reservation #:", reservation.reservation_number);
    const vehicle = reservation.vehicles;
    const carModel = vehicle?.car_models;
    if (vehicle || carModel) {
      const plate = vehicle?.license_plate || "";
      const brandModel = carModel ? `${carModel.brand} ${carModel.model}` : "";
      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...MID_GRAY);
      doc.text("Vehicle:", margin + halfW, y);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...BLACK);
      doc.text([plate, brandModel].filter(Boolean).join(" — "), margin + halfW + 42, y);
    }
    y += 5;
  }

  y += 6;

  // ── TOTAL CHARGE ──
  doc.setFillColor(...TABLE_HEADER_BG);
  doc.rect(margin, y - 4, contentWidth, 8, "F");
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...DARK_GRAY);
  doc.text("Total Invoice Amount", margin + 3, y);
  doc.text(fmt(effectiveTotal), pageWidth - margin - 3, y, { align: "right" });
  y += 12;

  // ── PAYMENTS TABLE ──
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BLACK);
  doc.text("Payments Received", margin, y);
  y += 2;
  doc.setDrawColor(...BLACK);
  doc.setLineWidth(0.4);
  doc.line(margin, y, margin + 50, y);
  y += 6;

  if (paymentRecords.length === 0 && depositApplied <= 0) {
    doc.setFontSize(9);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(...MID_GRAY);
    doc.text("No payments recorded yet.", margin + 3, y);
    y += 8;
  } else {
    // Table header
    const colDate = margin + 3;
    const colMethod = margin + 45;
    const colAmount = pageWidth - margin - 3;

    doc.setFillColor(...TABLE_HEADER_BG);
    doc.rect(margin, y - 4, contentWidth, 7, "F");
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...DARK_GRAY);
    doc.text("Date", colDate, y);
    doc.text("Method", colMethod, y);
    doc.text("Amount", colAmount, y, { align: "right" });
    y += 6;

    // Payment rows
    const sortedPayments = [...paymentRecords].sort((a, b) => new Date(a.payment_date).getTime() - new Date(b.payment_date).getTime());
    sortedPayments.forEach((pr, idx) => {
      if (idx % 2 === 1) {
        doc.setFillColor(...ROW_ALT_BG);
        doc.rect(margin, y - 3.5, contentWidth, 6, "F");
      }
      doc.setFontSize(8.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...BLACK);
      doc.text(format(new Date(pr.payment_date + "T00:00:00"), "MMM d, yyyy"), colDate, y);
      doc.text(pr.payment_method || "—", colMethod, y);
      doc.text(fmt(pr.amount), colAmount, y, { align: "right" });
      y += 6;
    });

    if (depositApplied > 0) {
      doc.setFillColor(...ROW_ALT_BG);
      doc.rect(margin, y - 3.5, contentWidth, 6, "F");
      doc.setFontSize(8.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...BLACK);
      doc.text("Deposit Applied", colDate, y);
      doc.text("Deposit", colMethod, y);
      doc.text(fmt(depositApplied), colAmount, y, { align: "right" });
      y += 6;
    }

    y += 4;
  }

  // ── SUMMARY ──
  doc.setDrawColor(...BLACK);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  const summaryLabelX = pageWidth - margin - 70;
  const summaryValueX = pageWidth - margin - 3;

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...DARK_GRAY);
  doc.text("Total Charges:", summaryLabelX, y);
  doc.setTextColor(...BLACK);
  doc.text(fmt(effectiveTotal), summaryValueX, y, { align: "right" });
  y += 6;

  doc.setTextColor(...DARK_GRAY);
  doc.text("Total Paid:", summaryLabelX, y);
  doc.setTextColor(34, 139, 34);
  doc.text(fmt(amountPaid + depositApplied), summaryValueX, y, { align: "right" });
  y += 8;

  // Remaining balance — highlighted
  doc.setFillColor(255, 245, 245);
  doc.rect(summaryLabelX - 5, y - 5, pageWidth - margin - summaryLabelX + 8, 10, "F");
  doc.setDrawColor(220, 50, 50);
  doc.setLineWidth(0.4);
  doc.rect(summaryLabelX - 5, y - 5, pageWidth - margin - summaryLabelX + 8, 10, "S");
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(200, 30, 30);
  doc.text("Remaining Balance:", summaryLabelX, y + 1);
  doc.text(fmt(remainingBalance), summaryValueX, y + 1, { align: "right" });

  return doc.output("blob");
}

export async function viewBalanceStatementPdf(data: BalanceStatementData): Promise<void> {
  const newWindow = window.open("", "_blank");
  const blob = await generateBalanceStatementPdf(data);
  const url = URL.createObjectURL(blob);
  if (newWindow) { newWindow.location.href = url; } else { window.location.href = url; }
}

export async function downloadBalanceStatementPdf(data: BalanceStatementData, filename?: string): Promise<void> {
  const blob = await generateBalanceStatementPdf(data);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || `Balance-Statement-${data.invoice.invoice_number}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
