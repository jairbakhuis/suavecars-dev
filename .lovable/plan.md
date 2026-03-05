

## Issue Analysis

Three problems identified:

1. **Email not sent to biller**: The `ConfirmationStep` passes `recipientEmail` (client email) to `send-reservation-email`, but the biller routing logic in the edge function correctly reads from `reservation.has_separate_biller`. However, the `recipientEmail` value overrides `client.email` via `targetEmail`, and the biller logic at line ~2091 works correctly. The real issue: `recipientEmail` is set to the editable email field value (which defaults to client email), and this becomes `targetEmail`. The biller logic then sends TO biller and CC's `targetEmail`. This should work — but need to verify the reservation actually has `has_separate_biller=true` stored. The confirmation step should also explicitly pass `billerEmail` for redundancy.

2. **Edge function Invoice PDF missing biller section**: The `generateInvoicePDF` function (lines 388-415) in the edge function has no biller information at all — just "RENTER INFORMATION".

3. **Client-side Invoice PDF**: Already has biller info as "BILL TO" above renter (lines 236-260 of `invoice-pdf-generator.ts`), but user wants it as a section **below** renter information, not above.

## Plan

### 1. Fix email sending to include biller explicitly
- **`src/components/reservations/wizard/ConfirmationStep.tsx`**: Pass `billerEmail` in the function invoke body when `has_separate_biller` is true.

### 2. Add biller section to edge function Invoice PDF
- **`supabase/functions/send-reservation-email/index.ts`**:
  - Update `generateInvoicePDF` function signature to accept biller fields (`billerName`, `billerEmail`, `billerAddress`, `hasSeparateBiller`).
  - Add a "BILLER INFORMATION" section below "RENTER INFORMATION" when biller exists, showing Company/Name, Email, and Address.
  - Update the caller to pass biller data from the reservation record.

### 3. Move biller section in client-side Invoice PDF
- **`src/lib/invoice-pdf-generator.ts`**: Move the "BILL TO" section from above renter to **below** renter as "BILLER INFORMATION", showing Company, Email, Address in the same style as renter info.

### 4. Add biller section to settlement PDF
- Same file (`invoice-pdf-generator.ts`): The settlement type uses the same `generateInvoicePdf` function, so the biller section will automatically apply there too.

### 5. Add biller section to edge function email HTML
- **`supabase/functions/send-reservation-email/index.ts`**: Add a "Biller" section in the confirmation email HTML body when a separate biller exists.

