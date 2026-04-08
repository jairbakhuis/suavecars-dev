import { Invoice, getInvoiceBalance } from "@/hooks/use-invoices";
import { format, addDays } from "date-fns";
import { generateCsvString, downloadCsv } from "./csv-utils";

const ZOHO_HEADERS = [
  "Invoice Date",
  "Invoice Number",
  "Estimate Number",
  "Invoice Status",
  "Customer Name",
  "Is Tracked For MOSS",
  "Due Date",
  "Expected Payment Date",
  "PurchaseOrder",
  "Template Name",
  "Currency Code",
  "Exchange Rate",
  "Item Name",
  "SKU",
  "Item Desc",
  "Quantity",
  "Item Price",
  "Usage unit",
  "Discount",
  "Expense Reference ID",
  "Is Inclusive Tax",
  "Discount Amount",
  "Item Tax1",
  "Item Tax1 Type",
  "Item Tax1 %",
  "Project Name",
  "Notes",
  "Terms & Conditions",
  "Payment Terms",
  "Payment Terms Label",
  "Payment Date",
];

function getItemName(invoiceType: string): string {
  switch (invoiceType) {
    case "damage":
      return "Damage Repair";
    case "fuel":
      return "Fuel Charge";
    case "sale":
      return "Vehicle Sale";
    case "rental":
    default:
      return "Vehicle Rental";
  }
}

function getZohoStatus(invoice: Invoice): string {
  if (invoice.payment_status === "paid") return "Paid";
  return "Unpaid";
}

function formatZohoDate(dateStr: string): string {
  const d = new Date(dateStr);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

function getDescription(invoice: Invoice): string {
  const parts: string[] = [];
  if (invoice.reservations?.reservation_number) {
    parts.push(`Res: ${invoice.reservations.reservation_number}`);
  }
  const vehicle = invoice.reservations?.vehicles;
  if (vehicle?.car_models) {
    parts.push(`${vehicle.car_models.brand} ${vehicle.car_models.model}`);
  }
  if (vehicle?.license_plate) {
    parts.push(vehicle.license_plate);
  }
  return parts.join(" - ");
}

function formatDate(dateStr: string): string {
  return format(new Date(dateStr), "yyyy-MM-dd");
}

function getTaxPercentage(invoice: Invoice): string {
  if (!invoice.tax_amount || invoice.tax_amount === 0) return "0";
  if (invoice.subtotal > 0) {
    const pct = (invoice.tax_amount / invoice.subtotal) * 100;
    return Math.round(pct).toString();
  }
  return "0";
}

function getNotes(invoice: Invoice): string {
  const balance = getInvoiceBalance(invoice);
  const parts: string[] = [];
  if (invoice.payment_status === "partial") {
    parts.push(`Partial payment - ${balance.toFixed(2)} outstanding`);
  } else if (invoice.payment_status === "overdue") {
    parts.push(`Overdue - ${balance.toFixed(2)} outstanding`);
  }
  return parts.join(". ") || "Thanks for your business.";
}

export function exportZohoCSV(invoices: Invoice[], currencyCode: string, ratesIncludeTax?: boolean): void {
  const rows = invoices.map((inv) => {
    const customer = inv.clients
      ? `${inv.clients.first_name} ${inv.clients.last_name}`
      : "";
    const invoiceDate = formatDate((inv as any).invoice_date ? (inv as any).invoice_date + "T00:00:00" : inv.created_at);
    const dueDate = inv.due_date
      ? formatDate(inv.due_date)
      : formatDate(addDays(new Date((inv as any).invoice_date ? (inv as any).invoice_date + "T00:00:00" : inv.created_at), 30).toISOString());
    const taxPct = getTaxPercentage(inv);
    const discountAmount = (inv.discount_amount || 0).toFixed(2);

    const paidDate = inv.payment_status === "paid" && inv.paid_date
      ? formatZohoDate(inv.paid_date)
      : "";

    return [
      invoiceDate,
      inv.invoice_number,
      "", // Estimate Number
      getZohoStatus(inv),
      customer,
      "", // Is Tracked For MOSS
      dueDate,
      "", // Expected Payment Date
      "", // PurchaseOrder
      "", // Template Name
      currencyCode,
      "1", // Exchange Rate
      getItemName(inv.invoice_type),
      "", // SKU
      getDescription(inv),
      "1", // Quantity
      inv.subtotal.toFixed(2),
      "1", // Usage unit
      discountAmount !== "0.00" ? discountAmount : "0",
      "", // Expense Reference ID
      ratesIncludeTax ? "TRUE" : "FALSE", // Is Inclusive Tax
      discountAmount,
      taxPct !== "0" ? "Tax" : "",
      taxPct !== "0" ? "ItemAmount" : "",
      taxPct,
      "", // Project Name
      getNotes(inv),
      "", // Terms & Conditions
      "30", // Payment Terms
      "Net 30", // Payment Terms Label
      paidDate, // Payment Date
    ];
  });

  const csv = generateCsvString(ZOHO_HEADERS, rows);
  const dateStr = format(new Date(), "yyyy-MM-dd");
  downloadCsv(csv, `invoices-zoho-${dateStr}.csv`);
}
