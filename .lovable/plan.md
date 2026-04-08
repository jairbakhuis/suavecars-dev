
# Vehicle Sale Invoice Feature

## Overview
When a tenant marks a vehicle as "sold," a wizard dialog will appear to capture the sale price and an optional initial payment. This generates a **sale invoice** (type: `sale`) that behaves like other invoices — supporting partial payments, payment history, Zoho sync, and CSV export.

## Technical Plan

### 1. Database Migration
- Add `'sale'` as a valid `invoice_type` value (the column is `text NOT NULL DEFAULT 'rental'` — no enum constraint, so no schema change needed for the type itself)
- Make `reservation_id` **nullable** on the `invoices` table — sale invoices have no reservation. Currently it's `NOT NULL`
- Update the **public INSERT RLS policy** on `invoices` to allow `reservation_id IS NULL` when `invoice_type = 'sale'`
- Add a `vehicle_id` column to `invoices` (nullable UUID) to link sale invoices directly to the sold vehicle

### 2. Update Invoice Types (`src/hooks/use-invoices.ts`)
- Add `"sale"` to the `InvoiceType` union type
- Update `generateInvoiceNumber` to use prefix `SAL` for sale invoices
- Update `useCreateInvoice` to allow `reservation_id` to be optional/null and accept `vehicle_id`

### 3. Create Sale Wizard Dialog (`src/components/fleet/VehicleSaleWizardDialog.tsx`)
- Modal triggered when vehicle status changes to "sold" in Fleet page
- **Step 1**: Confirm sale price (pre-filled from amount entered), sale date, optional buyer name/notes
- **Step 2**: Register initial payment — full or partial, with payment method selector (cash/card/transfer)
- On submit: creates the sale invoice + payment record, then updates vehicle status to sold

### 4. Update Fleet Page (`src/pages/Fleet.tsx`)
- When status is changed to "sold" and form is submitted, instead of immediately saving, open the `VehicleSaleWizardDialog`
- The wizard handles creating the invoice and updating the vehicle status

### 5. Update Invoices Page (`src/pages/Invoices.tsx`)
- Add a **"Sales"** tab alongside Rental, Damage, Fuel, Settlements
- Update `tabFilteredInvoices` to filter `invoice_type === "sale"` for the new tab and exclude sales from other tabs (like settlements are excluded)
- Update `nonSettlementInvoices` to also exclude sale invoices from rental stats (or include them separately)
- Update filter options to include "Sale" type
- Add `Car` icon for sale invoice type badge

### 6. Update Invoice Details Dialog (`src/components/invoices/InvoiceDetailsDialog.tsx`)
- Handle sale invoices that have no `reservation_id` — show vehicle info instead
- Payment recording already works generically, so no changes needed there

### 7. Zoho Books Sync (`supabase/functions/zoho-sync-invoice/index.ts`)
- Add handling for `invoice_type === 'sale'` — use "Vehicle Sale" as the line item description
- Fetch vehicle details (brand, model, license plate) for the line item description
- Tax handling: sale invoices follow the same tax policy (taxable on vehicle sale amount)
- Payment sync already works via the existing `zoho-record-payment` flow

### 8. CSV Export (`src/lib/export/`)
- Update QuickBooks and Zoho export mappings to handle "Vehicle Sale" invoice type

### Files to Create
- `src/components/fleet/VehicleSaleWizardDialog.tsx`

### Files to Modify
- `supabase/migrations/` — new migration for `reservation_id` nullable + `vehicle_id` column
- `src/hooks/use-invoices.ts` — type + create mutation updates
- `src/pages/Fleet.tsx` — trigger wizard on sold status
- `src/pages/Invoices.tsx` — add Sales tab + filtering
- `src/components/invoices/InvoiceDetailsDialog.tsx` — handle no-reservation invoices
- `src/lib/export/quickbooks-export.ts` — add sale type mapping
- `src/lib/export/zoho-export.ts` — add sale type mapping
- `supabase/functions/zoho-sync-invoice/index.ts` — handle sale invoices
