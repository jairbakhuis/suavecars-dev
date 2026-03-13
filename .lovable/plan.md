

# Updated Plan: Tax-Inclusive Display Breakdown

This plan extends the previously approved plan with two additions and one safety guard.

## Addition 1: Zoho Invoice Sync (`supabase/functions/zoho-sync-invoice/index.ts`)

**Current behavior**: For tax-inclusive tenants, line items are scaled UP to include tax, and `is_inclusive_tax: true` is sent so Zoho extracts the tax internally.

**Change**: Switch to sending line items at their **ex-tax** amounts (no scaling), set `is_inclusive_tax: false`, and do NOT attach `tax_id` to individual line items. Instead, use `extractTaxFromInclusive` logic (server-side equivalent) to compute total tax, then verify the invoice total matches the original inclusive amount. Zoho will treat line items as pre-tax and add the tax on top, arriving at the correct inclusive total.

Specifically in the edge function:
- Remove the `isInclusiveTax` scaling block (lines ~470-493)
- Always send `is_inclusive_tax: false`
- For inclusive tenants: line item rates are already pre-tax (from `parseLineItems` using `subtotal`), keep them as-is
- Attach `tax_id` to each positive line item so Zoho calculates tax per line
- The sum of (pre-tax items + Zoho-calculated tax) will equal the original inclusive total

This is simpler and more reliable than the current scaling approach.

## Addition 2: Zoho CSV Export (`src/lib/export/zoho-export.ts`)

**Current behavior** (line 136): Uses `inv.subtotal` as the line item rate and derives tax percentage from `tax_amount / subtotal`.

**Change**: For tax-inclusive tenants, the `subtotal` stored in DB is already pre-tax (per memory). The CSV already sends `"TRUE"` for `Is Inclusive Tax` (line 140). So the current export is actually correct — subtotal is pre-tax, tax percentage is derived, and Zoho reconstructs the inclusive total.

**However**, we need to pass `ratesIncludeTax` context into the export function to ensure correctness:
- Add an optional `ratesIncludeTax` parameter to `exportZohoCSV`
- When `ratesIncludeTax` is true: set `Is Inclusive Tax` to `"TRUE"` (already done) and use `inv.subtotal` as rate (already pre-tax)
- When false: set `Is Inclusive Tax` to `"FALSE"` and use `inv.subtotal` as rate, with tax added on top

This is a minor change since the current behavior is mostly correct.

## Addition 3: Settlement Notes Parsing Safety Guard

In every place where settlement charges are parsed from the `notes` field (semicolon-separated format like `"Damage: 100; Fuel: 50"`), add a guard:

```typescript
const amount = parseFloat(match[2]);
if (isNaN(amount) || amount <= 0) {
  // Show raw value, skip tax extraction
} else {
  const { exTax, tax } = extractTaxFromInclusive(amount, taxRate);
  // Use exTax for display
}
```

This applies to:
- `InvoiceDetailsDialog.tsx` (settlement breakdown parsing)
- `invoice-pdf-generator.ts` (settlement PDF line items)
- `send-reservation-email/index.ts` (edge function settlement PDF)

## Files to Change (complete list)

1. `src/lib/pricing-utils.ts` — add `extractTaxFromInclusive()`
2. `src/components/booking/PriceSummary.tsx` — inclusive display breakdown
3. `src/components/reservations/ReturnPaymentStep.tsx` — settlement summary
4. `src/components/invoices/InvoiceDetailsDialog.tsx` — admin invoice detail + settlement parsing safety
5. `src/components/reservations/wizard/ContractPreviewStep.tsx` — wizard preview
6. `src/components/reservations/details/ReservationDetailsTab.tsx` — reservation detail
7. `src/lib/invoice-pdf-generator.ts` — client-side PDF + settlement parsing safety
8. `supabase/functions/send-reservation-email/index.ts` — edge function PDF + settlement parsing safety
9. `supabase/functions/zoho-sync-invoice/index.ts` — send ex-tax line items, remove inclusive scaling
10. `src/lib/export/zoho-export.ts` — pass `ratesIncludeTax` flag, ensure correct `Is Inclusive Tax` field
11. `src/components/invoices/ExportInvoicesDialog.tsx` — pass `ratesIncludeTax` to export function

All changes remain display-only for UI components. The Zoho sync change aligns what Zoho receives with what the UI shows. No database schema changes needed.

