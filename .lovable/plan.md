

# Invoice CSV Export with Date Picker (QuickBooks Online)

## Overview
Add an "Export" button to the Invoices page that opens a dialog with a month/date-range picker. The tenant selects a period, and the system exports ALL invoices from that period as a QuickBooks Online-compatible CSV -- regardless of the current tab or "Hide paid" filter. The CSV will clearly indicate payment status (paid, pending, partial, overdue) and the correct outstanding amounts.

## How It Works

1. Tenant clicks the "Export" button (next to the "New Invoice" button in the page header area)
2. A dialog opens with:
   - A date range picker (start date and end date) to select the billing period
   - A format selector (starting with "QuickBooks Online", extensible for Zoho later)
   - A preview count showing how many invoices fall within the selected period
   - An "Export CSV" button
3. The system queries all invoices within the selected date range (by `created_at`), ignoring tab/hide-paid filters
4. A CSV file is generated and downloaded

## CSV Structure (QuickBooks Online Format)

Each invoice becomes a row with these columns from the sample template:

| Column | Source |
|--------|--------|
| `*InvoiceNo` | `invoice_number` |
| `*Customer` | Client first + last name |
| `*InvoiceDate` | `created_at` formatted DD/MM/YYYY |
| `*DueDate` | `due_date` or created_at + 30 days |
| `Terms` | "Net 30" |
| `Memo` | Payment status label: "PAID", "PENDING", "PARTIAL - [amount] outstanding", "OVERDUE" |
| `Item(Product/Service)` | "Vehicle Rental", "Damage Repair", or "Fuel Charge" based on `invoice_type` |
| `ItemDescription` | Reservation number + vehicle info |
| `ItemQuantity` | 1 |
| `ItemRate` | subtotal |
| `*ItemAmount` | subtotal |
| `*ItemTaxCode` | Tax percentage (e.g. "9%") or "Exempt" if no tax |
| `ItemTaxAmount` | tax_amount |
| `Currency` | From tenant business settings |

The `Memo` field is the key differentiator for accountants to see payment status at a glance. For partial payments, it will show the exact outstanding balance.

## Technical Details

### New files

**`src/lib/export/csv-utils.ts`**
- `escapeCsvValue(value)`: Handles commas, quotes, newlines in cell values
- `generateCsvString(headers, rows)`: Builds the CSV content string
- `downloadCsv(content, filename)`: Triggers browser download via Blob URL

**`src/lib/export/quickbooks-export.ts`**
- `exportQuickBooksCSV(invoices: Invoice[], currencyCode: string)`: Maps invoices to QuickBooks CSV rows
- Maps `invoice_type` to item names: rental -> "Vehicle Rental", damage -> "Damage Repair", fuel -> "Fuel Charge"
- Calculates outstanding balance: `total_amount - (amount_paid || 0)`
- Sets Memo based on `payment_status` with outstanding amount for partial
- Formats dates as DD/MM/YYYY per QuickBooks convention

**`src/lib/export/index.ts`**
- Export format registry with `id`, `label`, and `exportFn`
- Starts with QuickBooks, easily extended by adding new entries

**`src/components/invoices/ExportInvoicesDialog.tsx`**
- Dialog component with two date pickers (start/end date)
- Format dropdown (QuickBooks Online selected by default)
- Shows count of invoices in selected range
- Fetches invoices for the date range from the already-loaded data
- Calls the selected format's export function on confirm

### Modified files

**`src/pages/Invoices.tsx`**
- Add "Export" button (with Download icon) in the page header next to "New Invoice"
- Import and render `ExportInvoicesDialog`
- Pass full `invoices` array (unfiltered) and currency code to the dialog

