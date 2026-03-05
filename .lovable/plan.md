

## Stripe Payments in Pickup/Return Flow + Payment Settings Tab

### Overview

Add Stripe Connect for tenant client payments, scoped to the pickup and return flows. Each tenant can configure their Stripe account and payment methods in a new "Payments" settings tab.

### 1. Database Changes

Add columns to `tenants` table:
- `stripe_account_id TEXT` (nullable) -- connected Stripe account ID
- `stripe_onboarding_complete BOOLEAN DEFAULT false`

Add business settings keys (via insert, not migration):
- `payment_methods_enabled` -- JSON array of enabled methods, e.g. `["cash","card","bank_transfer","stripe"]`
- `stripe_connected` -- boolean flag for UI

### 2. Edge Function: `stripe-connect-onboard`

- Authenticated endpoint (tenant admin only)
- Creates a Stripe Connect Standard account using the platform `STRIPE_SECRET_KEY`
- Generates an account link (OAuth onboarding URL) and returns it
- Has a callback handler to verify the account and store `stripe_account_id` on the tenant record
- Config: `verify_jwt = false` (validates auth in code)

### 3. Edge Function: `stripe-connect-checkout`

- Creates a Stripe Checkout session on behalf of the tenant's connected account
- Accepts: `reservationId`, `amount`, `description`, `type` (deposit/rental/damages)
- Uses `stripe_account` parameter to route payment to tenant
- Returns checkout URL
- Success/cancel URLs point back to the admin panel pickup/return flow

### 4. New Settings Tab: `PaymentSettingsTab`

New file: `src/components/settings/PaymentSettingsTab.tsx`

Contains:
- **Payment Methods section**: Checkboxes/switches for Cash, Card (POS), Bank Transfer, Stripe (online)
- **Stripe Connect section**: 
  - "Connect Stripe Account" button (triggers onboarding flow)
  - Connection status indicator (connected/not connected)
  - Account info display when connected
  - "Disconnect" option
- Reads/writes to `business_settings` via existing hooks

Add tab to `Settings.tsx`:
- New `TabsTrigger value="payments"` and corresponding `TabsContent`

### 5. Update Pickup Payment Step (`PickupPaymentStep.tsx`)

- Fetch tenant's enabled payment methods from business settings
- Only show enabled payment methods in the Select dropdown
- Add "Stripe" as a payment method option when enabled and connected
- When "Stripe" is selected:
  - Show a "Send Payment Link" or "Open Stripe Checkout" button
  - Calls `stripe-connect-checkout` edge function with rental amount + deposit
  - Opens checkout URL in new tab
  - Polls or listens for payment completion, then marks as received

### 6. Update Return Payment Step (`ReturnPaymentStep.tsx`)

- Same pattern: filter payment methods by tenant settings
- Add Stripe option for collecting remaining balance, damage charges, fuel charges
- "Collect via Stripe" button that creates a checkout session for the total amount due

### 7. Update VehiclePickupReturn.tsx

- Pass enabled payment methods to both payment step components
- After Stripe checkout completes (via polling the reservation/invoice status), auto-update the payment form state

### Files to Create/Edit

| File | Action |
|------|--------|
| `src/components/settings/PaymentSettingsTab.tsx` | Create |
| `src/pages/Settings.tsx` | Add payments tab |
| `src/components/reservations/PickupPaymentStep.tsx` | Add Stripe option + filter methods |
| `src/components/reservations/ReturnPaymentStep.tsx` | Add Stripe option + filter methods |
| `src/components/reservations/VehiclePickupReturn.tsx` | Pass payment method settings |
| `supabase/functions/stripe-connect-onboard/index.ts` | Create |
| `supabase/functions/stripe-connect-checkout/index.ts` | Create |
| `supabase/config.toml` | Add function configs |
| Database migration | Add `stripe_account_id` and `stripe_onboarding_complete` to `tenants` |

### Technical Notes

- Uses existing `STRIPE_SECRET_KEY` secret (already configured)
- Stripe Connect Standard accounts -- tenants manage their own Stripe dashboard
- No webhook needed initially; we poll checkout session status from the frontend after redirect
- Payment method filtering is purely UI-side based on `business_settings`

