

# Downpayment Feature

## Overview
Add a per-tenant "Downpayment" toggle in General Settings. When enabled, reservations start as **pending** (instead of confirmed), the client receives an email with bank transfer details, and the reservation only becomes **confirmed** when the admin manually changes the status -- which then auto-triggers a confirmation email.

## Settings UI Changes

**File: `src/components/settings/GeneralSettingsTab.tsx`**

Add a new "Downpayment" card (between the Deposit card and WhatsApp card, or after Deposit) with:
- A **Switch** toggle: "Require Downpayment"
- When enabled, show 3 fields:
  - **Bank Account (IBAN)** - text input
  - **BIC/SWIFT Code** - text input
  - **Downpayment Amount** - number input (with currency symbol)
- Each field has a Save button (same pattern as existing tax rate / deposit fields)
- These are stored as `business_settings` keys: `downpayment_enabled`, `downpayment_bank_account`, `downpayment_bic_swift`, `downpayment_amount`

## Reservation Flow Changes

### 1. Public Checkout (`src/pages/public/Checkout.tsx`)
- After creating the reservation, check the `downpayment_enabled` setting
- If enabled: reservation status stays **pending** (it already defaults to pending, so no change needed here)
- If disabled: keep current behavior (reservation is created as pending anyway, emails still go out)

### 2. Email with Downpayment Info (`supabase/functions/send-reservation-email/index.ts`)
- When generating the reservation email, check if `downpayment_enabled` is true for that tenant
- If yes, add an extra section to the email HTML (similar to the deposit block) showing:
  - "A downpayment of [amount] is required to confirm your reservation"
  - Bank Account: [IBAN]
  - BIC/SWIFT: [code]
  - "After receiving your payment, we will confirm your reservation"
- Also include this info in the PDF if relevant

### 3. Auto-send Confirmation Email on Status Change (`src/pages/Reservations.tsx` + `src/hooks/use-reservations.ts`)
- In the `handleUpdateReservation` function on the Reservations page: after updating status to "confirmed", automatically trigger the `send-reservation-email` edge function
- This sends a confirmation email to the client (the existing email template, but now without the downpayment block since it's confirmed)
- The edge function already handles the email -- we just need to call it when status changes to "confirmed"

## Translation Keys

Add to both `en.json` and `nl.json`:
- `settings.downpayment` / `Aanbetaling`
- `settings.downpaymentDescription` / `Vereis een aanbetaling voordat de reservering wordt bevestigd`
- `settings.requireDownpayment` / `Aanbetaling vereist`
- `settings.bankAccount` / `Bankrekening (IBAN)`
- `settings.bicSwift` / `BIC/SWIFT code`
- `settings.downpaymentAmount` / `Aanbetalingsbedrag`
- `settings.downpaymentEnabled` / `Aanbetaling ingeschakeld`
- `settings.downpaymentDisabled` / `Aanbetaling uitgeschakeld`
- `reservations.confirmationEmailSent` / `Bevestigingsmail verstuurd`

## Technical Summary

| What | Where | Change |
|------|-------|--------|
| Settings UI | `GeneralSettingsTab.tsx` | New card with toggle + 3 fields |
| Settings storage | `business_settings` table | 4 new keys (no schema change needed) |
| Email template | `send-reservation-email/index.ts` | Add downpayment block with bank details |
| Auto-confirm email | `Reservations.tsx` | Call email function when status changes to confirmed |
| Translations | `en.json`, `nl.json` | ~10 new keys |

No database schema changes are needed -- the existing `business_settings` table handles everything via key-value pairs, and the reservation status "pending" already exists.

