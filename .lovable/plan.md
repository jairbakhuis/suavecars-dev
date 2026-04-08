

# Add "Download Balance Statement" to Invoice Details

## Overview
Add a button to the invoice detail dialog that generates a downloadable **Balance Statement PDF** — a customer-facing summary showing the invoice total, payments received so far, and the remaining balance. This gives tenants a quick way to share payment status with customers.

## Plan

### 1. Add statement PDF generator function (`src/lib/invoice-pdf-generator.ts`)
- Add a new exported function `generateBalanceStatementPdf(data)` that creates a single-page PDF containing:
  - Company header (logo, name, address)
  - Title: "Balance Statement"
  - Invoice reference (number, date, type)
  - Client name and details
  - Vehicle / reservation reference (if applicable)
  - **Charges section**: invoice total amount
  - **Payments section**: list of individual payment records (date, method, amount)
  - Deposit applied (if any)
  - **Summary**: Total Paid, Remaining Balance (highlighted)
  - Footer with date generated
- Add companion `viewBalanceStatementPdf()` and `downloadBalanceStatementPdf()` functions
- Reuse the existing PDF header/logo logic from `generateInvoicePdf`

### 2. Add button to `InvoiceDetailsDialog.tsx`
- Add a "Balance Statement" button in the action buttons row (next to View PDF / Download)
- Only show when the invoice has a remaining balance > 0 (partially paid or pending with payments)
- On click, call `downloadBalanceStatementPdf()` with current invoice data, payment records, company info, and currency settings
- Also add a "View" variant that opens in a new tab

### Files to modify
- `src/lib/invoice-pdf-generator.ts` — add balance statement PDF generation functions
- `src/components/invoices/InvoiceDetailsDialog.tsx` — add the button and wire up the data

