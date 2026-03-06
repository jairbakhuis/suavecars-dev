

## Plan: Separate Bank Details into Own Section + Add to Invoice/Settlement Footers

### What Changes

**1. Settings UI (`GeneralSettingsTab.tsx`)**
- Move the bank detail fields (Bank Name, Bank Account, BIC/SWIFT) OUT of the downpayment card into a new standalone "Bank Details" card above the downpayment card
- Keep the same setting keys (`downpayment_bank_name`, `downpayment_bank_account`, `downpayment_bic_swift`) so existing data is preserved
- The bank fields are always visible (not gated behind the downpayment toggle)
- Downpayment card becomes just: toggle + amount field
- Add an optional "Account Holder" field (`downpayment_bank_holder`) for completeness

**2. Invoice PDF footer (`invoice-pdf-generator.ts`)**
- Add a bank details footer section at the bottom of ALL invoices (rental + settlement) when bank details are filled in, showing Bank Name, Account Number, Account Holder, BIC/SWIFT
- Keep the existing downpayment block for pending invoices as-is (it references the same fields)

**3. Edge function settlement PDF (`send-inspection-email/index.ts`)**
- Fetch `downpayment_bank_name`, `downpayment_bank_account`, `downpayment_bank_holder`, `downpayment_bic_swift` settings
- Add bank details footer to the settlement PDF

**4. Edge function invoice PDF (`send-reservation-email/index.ts`)**
- Already fetches these settings for the downpayment block
- Add same bank details footer rendering to the `generateInvoicePDF` function

**5. Translations (`en.json`, `nl.json`)**
- Add labels: "Bank Details", "Account Holder", bank details description

### Key Decision
Reuse existing `downpayment_bank_*` setting keys — no database migration needed, no data loss for existing tenants.

