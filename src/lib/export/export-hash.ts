import { Invoice } from "@/hooks/use-invoices";

/**
 * Generate a deterministic hash of the financial fields that matter for export.
 * Uses a simple string-based hash (djb2) — sufficient for change detection.
 */
export function generateExportHash(invoice: Invoice): string {
  const fields = [
    invoice.total_amount?.toString() ?? "",
    invoice.subtotal?.toString() ?? "",
    invoice.tax_amount?.toString() ?? "",
    invoice.discount_amount?.toString() ?? "",
    invoice.payment_status ?? "",
    invoice.paid_date ?? "",
    invoice.due_date ?? "",
    invoice.created_at?.split("T")[0] ?? "",
    invoice.amount_paid?.toString() ?? "",
  ];
  const str = fields.join("|");
  // djb2 hash
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash + str.charCodeAt(i)) & 0xffffffff;
  }
  return hash.toString(36);
}

export interface ModifiedInvoiceInfo {
  invoice: Invoice;
  changes: string[];
}

/**
 * Detect which invoices in a batch have been modified since their last export.
 * Returns only invoices with a stored export_hash that differs from the current hash.
 */
export function detectModifiedInvoices(invoices: Invoice[]): ModifiedInvoiceInfo[] {
  const modified: ModifiedInvoiceInfo[] = [];

  for (const inv of invoices) {
    // Only check invoices that were previously exported
    if (!inv.last_exported_at || !inv.export_hash) continue;

    const currentHash = generateExportHash(inv);
    if (currentHash !== inv.export_hash) {
      const changes = describeChanges(inv);
      modified.push({ invoice: inv, changes });
    }
  }

  return modified;
}

function describeChanges(inv: Invoice): string[] {
  // We can't compare to old values (hash is opaque), so describe current state
  const changes: string[] = [];
  if (inv.paid_date) {
    const d = new Date(inv.paid_date + "T00:00:00");
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    changes.push(`Paid date changed to ${day}/${month}/${year}`);
  }
  if (inv.payment_status === "paid") {
    if (!changes.some((c) => c.includes("Paid date"))) {
      changes.push("Status changed to Paid");
    } else {
      changes[0] = `Status changed to Paid, paid date: ${changes[0].replace("Paid date changed to ", "")}`;
      changes.splice(1);
    }
  } else if (inv.payment_status !== "pending") {
    changes.push(`Status changed to ${inv.payment_status}`);
  }
  if (changes.length === 0) {
    changes.push(`Amount updated to ${inv.total_amount.toFixed(2)}`);
  }
  return changes;
}

/**
 * Format modified invoices into a copyable text block.
 */
export function formatModifiedInvoicesText(
  modifiedInvoices: ModifiedInvoiceInfo[],
  currencySymbol: string = "$"
): string {
  const lines = [
    "Invoices requiring manual update in Zoho Books:",
    "------------------------------------------------------",
  ];

  for (const { invoice, changes } of modifiedInvoices) {
    const clientName = invoice.clients
      ? `${invoice.clients.first_name} ${invoice.clients.last_name}`
      : "Unknown";
    lines.push(`Invoice #${invoice.invoice_number} — ${clientName} — ${changes.join(", ")}`);
  }

  lines.push("");
  lines.push("Please update these invoices manually in Zoho Books.");

  return lines.join("\n");
}

/**
 * Get the export status of an invoice.
 */
export type ExportStatus = "never" | "exported" | "modified";

export function getExportStatus(invoice: Invoice): ExportStatus {
  if (!invoice.last_exported_at) return "never";
  if (!invoice.export_hash) return "exported";
  const currentHash = generateExportHash(invoice);
  if (currentHash !== invoice.export_hash) return "modified";
  return "exported";
}
