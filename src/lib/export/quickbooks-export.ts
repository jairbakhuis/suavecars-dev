import { Invoice, getInvoiceBalance } from "@/hooks/use-invoices";
import { format, addDays } from "date-fns";
import { generateCsvString, downloadCsv } from "./csv-utils";

const QUICKBOOKS_HEADERS = [
  "*InvoiceNo",
  "*Customer",
  "*InvoiceDate",
  "*DueDate",
  "Terms",
  "Memo",
  "Item(Product/Service)",
  "ItemDescription",
  "ItemQuantity",
  "ItemRate",
  "*ItemAmount",
  "*ItemTaxCode",
  "ItemTaxAmount",
  "Currency",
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

function getMemo(invoice: Invoice): string {
  const balance = getInvoiceBalance(invoice);
  switch (invoice.payment_status) {
    case "paid":
      return "PAID";
    case "overdue":
      return `OVERDUE - ${balance.toFixed(2)} outstanding`;
    case "partial":
      return `PARTIAL - ${balance.toFixed(2)} outstanding`;
    case "pending":
    default:
      return "PENDING";
  }
}

function formatDate(dateStr: string): string {
  return format(new Date(dateStr), "dd/MM/yyyy");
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

function getTaxCode(invoice: Invoice): string {
  if (!invoice.tax_amount || invoice.tax_amount === 0) return "Exempt";
  if (invoice.subtotal > 0) {
    const pct = (invoice.tax_amount / invoice.subtotal) * 100;
    return `${Math.round(pct)}%`;
  }
  return "Exempt";
}

export function exportQuickBooksCSV(invoices: Invoice[], currencyCode: string): void {
  const rows = invoices.map((inv) => {
    const customer = inv.clients
      ? `${inv.clients.first_name} ${inv.clients.last_name}`
      : "";
    const invoiceDate = formatDate((inv as any).invoice_date ? (inv as any).invoice_date + "T00:00:00" : inv.created_at);
    const dueDate = inv.due_date
      ? formatDate(inv.due_date)
      : formatDate(addDays(new Date((inv as any).invoice_date ? (inv as any).invoice_date + "T00:00:00" : inv.created_at), 30).toISOString());

    return [
      inv.invoice_number,
      customer,
      invoiceDate,
      dueDate,
      "Net 30",
      getMemo(inv),
      getItemName(inv.invoice_type),
      getDescription(inv),
      "1",
      inv.subtotal.toFixed(2),
      inv.subtotal.toFixed(2),
      getTaxCode(inv),
      (inv.tax_amount || 0).toFixed(2),
      currencyCode,
    ];
  });

  const csv = generateCsvString(QUICKBOOKS_HEADERS, rows);
  const dateStr = format(new Date(), "yyyy-MM-dd");
  downloadCsv(csv, `invoices-quickbooks-${dateStr}.csv`);
}
