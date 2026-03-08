

## Plan: Add "Rates Include Tax" Toggle Setting

### Overview
Add a toggle below the tax rate field in Settings that lets the admin specify whether their rates are inclusive or exclusive of tax. This affects how tax is calculated everywhere and adds a message on invoices when rates include tax.

### How It Works

**Exclusive (current default):** `subtotal = rates`, `tax = subtotal × rate%`, `total = subtotal + tax`
**Inclusive (new option):** `total = rates`, `tax = total × rate / (100 + rate)`, `subtotal = total - tax`

### Changes

**1. Settings UI (`GeneralSettingsTab.tsx`)**
- Add a new `rates_include_tax` business setting (stored as `"true"/"false"`)
- Render a Switch toggle below the tax rate input: "Rates include tax"
- Update the preview section to show the correct calculation based on the toggle
- Auto-save on toggle change

**2. Tax calculation updates across all consumers**
Every place that reads `tax_rate` and computes `taxAmount = subtotal * (taxRate / 100)` needs to also read the `rates_include_tax` setting and reverse-calculate when inclusive. Files affected:
- `ReservationWizard.tsx` — wizard total calculation
- `ReservationDetailsTab.tsx` — detail view pricing breakdown
- `VehiclePickupReturn.tsx` — pickup/return settlement invoices
- `PriceSummary.tsx` — public booking price summary
- `Checkout.tsx` — public checkout page
- `DamageInvoiceForm.tsx` — damage invoice creation
- `InvoiceDetailsDialog.tsx` — invoice detail view
- `ContractPreviewStep.tsx` — contract preview
- `ContractTab.tsx` / `ClientDetailsDialog.tsx` — contract/client document generation

For each, the pattern change is:
```text
// Before (exclusive only):
taxAmount = subtotal * (taxRate / 100)
total = subtotal + taxAmount

// After (with inclusive check):
if (ratesIncludeTax) {
  taxAmount = total * taxRate / (100 + taxRate)
  subtotal = total - taxAmount
} else {
  taxAmount = subtotal * (taxRate / 100)
  total = subtotal + taxAmount
}
```

A shared utility function `calculateTax(amount, taxRate, inclusive)` will be created in `src/lib/pricing-utils.ts` to avoid duplicating this logic.

**3. Invoice PDF message (`invoice-pdf-generator.ts` + edge functions)**
- When `rates_include_tax` is true, add a note on the invoice PDF: "All rates are inclusive of {taxRate}% tax"
- Pass `ratesIncludeTax` flag through `InvoicePDFData` interface
- Same update in `send-reservation-email` edge function PDF generation

**4. Translations**
- Add English and Dutch translations for:
  - `settings.ratesIncludeTax` / `settings.ratesIncludeTaxDescription`
  - `invoices.ratesIncludeTaxNote`

### No database schema changes needed
This uses the existing `business_settings` key-value table with a new key `rates_include_tax`.

