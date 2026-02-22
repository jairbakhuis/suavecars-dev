import jsPDF from "jspdf";
import { format } from "date-fns";
import { Invoice } from "@/hooks/use-invoices";
import { formatCurrencySimple, getCurrencyConfig } from "@/hooks/use-currency";
import { addLogoToHeader } from "./pdf-logo-helper";

export interface InvoicePDFData {
  invoice: Invoice;
  companyInfo: {
    name: string;
    address?: string;
    phone?: string;
    email?: string;
  };
  taxRate?: number;
  currencyCode?: string;
  logoUrl?: string;
}

export async function generateInvoicePdf(data: InvoicePDFData): Promise<Blob> {
  const { invoice, companyInfo, taxRate = 0, currencyCode = "EUR", logoUrl } = data;
  const fmt = (amount: number) => formatCurrencySimple(amount, currencyCode);
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  // Add logo
  const logoHeight = await addLogoToHeader(doc, logoUrl, margin, y);
  if (logoHeight > 0) y += logoHeight + 5;

  const checkPageBreak = (requiredHeight: number) => {
    if (y + requiredHeight > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  // Get related data
  const reservation = invoice.reservations;
  const client = invoice.clients;
  const vehicle = reservation?.vehicles;
  const carModel = vehicle?.car_models;

  // Header - INVOICE
  doc.setFontSize(24);
  doc.setFont("helvetica", "bold");
  doc.text("INVOICE", pageWidth / 2, y, { align: "center" });
  y += 12;

  // Invoice type badge for damage invoices
  if (invoice.invoice_type === "damage") {
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(220, 38, 38);
    doc.text("DAMAGE INVOICE", pageWidth / 2, y, { align: "center" });
    doc.setTextColor(51, 51, 51);
    y += 8;
  }

  // Invoice number and date
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 102, 102);
  doc.text(`Invoice #: ${invoice.invoice_number}`, margin, y);
  doc.text(`Date: ${format(new Date(invoice.created_at), "MMMM d, yyyy")}`, pageWidth - margin, y, { align: "right" });
  y += 6;
  
  if (invoice.due_date) {
    doc.text(`Due Date: ${format(new Date(invoice.due_date), "MMMM d, yyyy")}`, pageWidth - margin, y, { align: "right" });
    y += 6;
  }
  
  // Payment status
  const statusColors: Record<string, [number, number, number]> = {
    paid: [34, 197, 94],
    pending: [234, 179, 8],
    partial: [249, 115, 22],
    overdue: [239, 68, 68],
    refunded: [168, 85, 247],
  };
  const statusColor = statusColors[invoice.payment_status] || [102, 102, 102];
  doc.setTextColor(...statusColor);
  doc.setFont("helvetica", "bold");
  doc.text(`Status: ${invoice.payment_status === "partial" ? "PARTIALLY PAID" : invoice.payment_status.toUpperCase()}`, pageWidth - margin, y, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setTextColor(51, 51, 51);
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
  doc.text(companyInfo.name, margin, y);
  y += 5;
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 102, 102);
  if (companyInfo.address) {
    doc.text(companyInfo.address, margin, y);
    y += 4;
  }
  if (companyInfo.phone) {
    doc.text(`Phone: ${companyInfo.phone}`, margin, y);
    y += 4;
  }
  if (companyInfo.email) {
    doc.text(`Email: ${companyInfo.email}`, margin, y);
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
  const clientName = client 
    ? `${client.first_name} ${client.last_name}`.trim() 
    : "N/A";
  doc.text(clientName, margin, y);
  y += 5;
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 102, 102);
  if (client?.address) {
    doc.text(client.address, margin, y);
    y += 4;
  }
  doc.text(`Phone: ${client?.phone || "N/A"}`, margin, y);
  y += 4;
  if (client?.email) {
    doc.text(`Email: ${client.email}`, margin, y);
    y += 4;
  }
  y += 8;

  // Reference numbers
  doc.setFontSize(9);
  doc.setTextColor(102, 102, 102);
  if (reservation) {
    doc.text(`Reservation: ${reservation.reservation_number}`, margin, y);
    y += 6;

    // Vehicle and rental period
    const vehicleName = carModel 
      ? `${carModel.brand || ""} ${carModel.model || ""}`.trim() 
      : "N/A";
    const licensePlate = vehicle?.license_plate || "N/A";
    if (vehicleName || licensePlate !== "N/A") {
      doc.text(`Vehicle: ${vehicleName || "N/A"} (${licensePlate})`, margin, y);
      y += 5;
    }
    doc.text(
      `Rental Period: ${format(new Date(reservation.start_date), "MMM d, yyyy")} - ${format(new Date(reservation.end_date), "MMM d, yyyy")}`,
      margin,
      y
    );
    y += 10;
  }
  y += 2;

  // Items table header
  doc.setFillColor(245, 245, 245);
  doc.rect(margin, y - 4, contentWidth, 10, "F");
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 51, 51);
  doc.text("Description", margin + 3, y + 2);
  doc.text("Amount", pageWidth - margin - 3, y + 2, { align: "right" });
  y += 10;

  // Line items
  doc.setFont("helvetica", "normal");
  
  if (invoice.invoice_type === "rental" && reservation) {
    // Calculate days
    const start = new Date(reservation.start_date);
    const end = new Date(reservation.end_date);
    const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
    const dailyRate = reservation.daily_rate || 0;
    const rentalAmount = days * dailyRate;

    // Main rental item
    doc.setTextColor(51, 51, 51);
    doc.text(`Vehicle Rental (${days} days @ ${fmt(dailyRate)}/day)`, margin + 3, y);
    doc.text(fmt(rentalAmount), pageWidth - margin - 3, y, { align: "right" });
    y += 6;
    doc.setDrawColor(229, 231, 235);
    doc.setLineWidth(0.1);
    doc.line(margin, y - 1, pageWidth - margin, y - 1);
  } else if (invoice.invoice_type === "damage") {
    // Damage invoice
    doc.setTextColor(51, 51, 51);
    doc.text("Damage Repair Costs", margin + 3, y);
    doc.text(fmt(invoice.subtotal), pageWidth - margin - 3, y, { align: "right" });
    y += 6;
    doc.setDrawColor(229, 231, 235);
    doc.setLineWidth(0.1);
    doc.line(margin, y - 1, pageWidth - margin, y - 1);

    // Show deposit applied if any
    if (invoice.deposit_applied && invoice.deposit_applied > 0) {
      checkPageBreak(8);
      doc.setTextColor(34, 197, 94);
      doc.text("Deposit Applied", margin + 3, y);
      doc.text(`-${fmt(invoice.deposit_applied)}`, pageWidth - margin - 3, y, { align: "right" });
      doc.setTextColor(51, 51, 51);
      y += 6;
      doc.line(margin, y - 1, pageWidth - margin, y - 1);
    }
  }

  y += 6;

  // Totals section
  const totalsX = pageWidth - margin - 60;

  // Subtotal
  doc.setFontSize(9);
  doc.setTextColor(102, 102, 102);
  doc.text("Subtotal:", totalsX, y);
  doc.setTextColor(51, 51, 51);
  doc.text(fmt(invoice.subtotal), pageWidth - margin - 3, y, { align: "right" });
  y += 6;

  // Tax (if applicable)
  if (invoice.tax_amount && invoice.tax_amount > 0) {
    doc.setTextColor(102, 102, 102);
    doc.text(`Tax${taxRate ? ` (${taxRate}%)` : ""}:`, totalsX, y);
    doc.setTextColor(51, 51, 51);
    doc.text(fmt(invoice.tax_amount), pageWidth - margin - 3, y, { align: "right" });
    y += 6;
  }

  // Discount (if applicable)
  if (invoice.discount_amount && invoice.discount_amount > 0) {
    doc.setTextColor(34, 197, 94);
    doc.text("Discount:", totalsX, y);
    doc.text(`-${fmt(invoice.discount_amount)}`, pageWidth - margin - 3, y, { align: "right" });
    doc.setTextColor(51, 51, 51);
    y += 6;
  }

  // Total line
  y += 2;
  doc.setDrawColor(51, 51, 51);
  doc.setLineWidth(0.5);
  doc.line(totalsX - 10, y, pageWidth - margin, y);
  y += 8;
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("TOTAL:", totalsX, y);
  doc.text(fmt(invoice.total_amount), pageWidth - margin - 3, y, { align: "right" });
  y += 10;

  // Payment status and amount paid section
  const amountPaid = invoice.amount_paid || 0;
  const remainingBalance = Math.max(0, invoice.total_amount - amountPaid);

  if (amountPaid > 0 || invoice.payment_status === "partial") {
    y += 4;
    doc.setFontSize(10);
    doc.setTextColor(34, 197, 94);
    doc.text("Amount Paid:", totalsX, y);
    doc.text(fmt(amountPaid), pageWidth - margin - 3, y, { align: "right" });
    y += 6;

    if (remainingBalance > 0) {
      doc.setTextColor(220, 38, 38);
      doc.text("Balance Due:", totalsX, y);
      doc.text(fmt(remainingBalance), pageWidth - margin - 3, y, { align: "right" });
      doc.setTextColor(51, 51, 51);
      y += 6;
    }
  }

  // Deposit note (for rental invoices)
  if (invoice.invoice_type === "rental" && reservation?.deposit_amount && reservation.deposit_amount > 0) {
    y += 4;
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(102, 102, 102);
    doc.text(`Security Deposit (refundable): ${fmt(reservation.deposit_amount)}`, totalsX - 30, y);
    y += 8;
  }

  // Payment info
  if (invoice.paid_at) {
    y += 5;
    doc.setTextColor(34, 197, 94);
    doc.setFont("helvetica", "bold");
    doc.text(`Paid on ${format(new Date(invoice.paid_at), "MMMM d, yyyy")}`, margin, y);
    if (invoice.payment_method) {
      doc.setFont("helvetica", "normal");
      doc.text(` via ${invoice.payment_method}`, margin + 60, y);
    }
    doc.setTextColor(51, 51, 51);
    y += 8;
  }

  // Notes
  if (invoice.notes) {
    y += 10;
    checkPageBreak(20);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(102, 102, 102);
    doc.text("NOTES", margin, y);
    y += 6;
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(51, 51, 51);
    const noteLines = doc.splitTextToSize(invoice.notes, contentWidth);
    noteLines.forEach((line: string) => {
      checkPageBreak(5);
      doc.text(line, margin, y);
      y += 5;
    });
  }

  // Payment terms
  y += 15;
  checkPageBreak(20);
  doc.setFontSize(9);
  doc.setTextColor(102, 102, 102);
  doc.text("Payment Terms: Due upon receipt", margin, y);
  y += 5;
  doc.text("Thank you for your business!", margin, y);

  return doc.output("blob");
}

export async function viewInvoicePdf(data: InvoicePDFData): Promise<void> {
  const blob = await generateInvoicePdf(data);
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank");
  // Note: URL is not revoked immediately so the browser can load the PDF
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
