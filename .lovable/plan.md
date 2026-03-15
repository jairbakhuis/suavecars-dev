
# Make Edit Invoice Summary Match View Invoice Breakdown

## Problem
When viewing an invoice, the Amount Details section shows a full itemized breakdown (Vehicle rental, Extra driver, Subtotal, Tax, Total). But when editing the same invoice, the summary at the bottom only shows a plain "Subtotal / Tax / Total Amount" — missing the line item details.

## Solution
Replace the plain summary block in the edit invoice section (`src/pages/Invoices.tsx`, lines 1097-1121) with the same itemized breakdown logic used in the view mode (`InvoiceDetailsDialog.tsx`). This means:

1. **Fetch reservation extras and location fees** for the invoice being edited (the reservation data is already available via `reservations` query)
2. **Calculate ex-tax line items** (Vehicle rental, extras, pickup/dropoff fees) using the same logic as the view dialog
3. **Render the full breakdown**: Vehicle rental → Extras → Fees → Discount → Subtotal (excl. tax) → Tax → Total (incl. tax)

### Changes in `src/pages/Invoices.tsx`
- In the `renderDialogContent()` edit branch (around line 1097), replace the static summary `<div>` with the full itemized breakdown that mirrors the view mode
- Use the existing `form.subtotal`, `form.tax_amount`, `form.discount_amount` values and the linked reservation's extras/fees to derive line items
- The reservation data is already fetched and accessible via `reservations` — look up the matching reservation by `form.reservation_id` to get extras and location fees
- Apply the same tax-inclusive ex-tax conversion logic when `ratesIncludeTax` is enabled
