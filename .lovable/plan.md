

# Auto-Expire Trials & Trial-Ended Limited Access Mode

## Overview
Implement automatic trial expiration, a "trial ended" limited-access mode (distinct from full suspension), and self-service payment to reactivate accounts.

## Current State
- `tenants` table has `trial_ends_at` (nullable timestamp) and `subscription_status` enum (`active`, `trial`, `suspended`, `cancelled`, `demo`)
- `suspended` status fully blocks access (renders "Account Suspended" page)
- No automatic trial expiration logic exists
- Platform Stripe checkout exists for platform invoices but not for trial-to-active conversion

## Plan

### 1. Add `trial_expired` to subscription_status enum
**Database migration:**
- Add `trial_expired` to the `subscription_status` enum
- This status allows limited access (unlike `suspended` which blocks everything)

### 2. Create `expire-trials` edge function
A new edge function (cron-triggered or combined with existing `expire-vehicle-statuses`) that:
- Queries all tenants where `subscription_status = 'trial'` AND `trial_ends_at < now()`
- Updates their `subscription_status` to `trial_expired`
- Sends a notification email to `jair.bakhuis@gmail.com` listing expired tenants

Add it to `config.toml` with `verify_jwt = false`.

### 3. Create `activate-tenant-checkout` edge function
A **no-auth** edge function that:
- Accepts `tenant_id` 
- Fetches the tenant and platform pricing settings (unit_price_usd, vehicle count)
- Creates a Stripe Checkout session for a one-time "activation" payment
- Uses metadata: `{ tenant_id, type: "trial_activation", platform: "suavecars" }`
- Success URL redirects back to the tenant admin with `?payment=activation_success`

### 4. Update `stripe-platform-webhook` to handle activation payments
When `checkout.session.completed` fires with `type: "trial_activation"`:
- Update the tenant's `subscription_status` from `trial_expired` to `active`
- Send notification email to `jair.bakhuis@gmail.com` confirming the activation and payment

### 5. Create `notify-manual-payment` edge function
A **no-auth** edge function that:
- Accepts `tenant_id`
- Sends an email to `jair.bakhuis@gmail.com` saying tenant X has indicated they've paid via bank transfer
- The platform admin then manually changes the status to `active`

### 6. Update `AppLayout.tsx` — trial_expired banner with limited access
Instead of the full block (like `suspended`), when `subscriptionStatus === "trial_expired"`:
- Show a **persistent top banner** (amber/warning color) with:
  - "Your free trial has ended. You have limited access — existing reservations can be managed but new bookings are disabled."
  - **"Pay Now"** button → invokes `activate-tenant-checkout` and redirects to Stripe
  - **"I've Paid via Bank Transfer"** button → invokes `notify-manual-payment`, shows confirmation toast
  - Bank account details text (fetched from platform settings or hardcoded)
- Render the normal layout below the banner (sidebar, nav, content)
- Adjust main content padding to account for the banner height

### 7. Block new reservation creation for `trial_expired` tenants
In `ReservationWizard.tsx`:
- Check `subscriptionStatus` from `useTenant()`
- If `trial_expired`, disable the "New Reservation" trigger and show a tooltip explaining trial has ended

In the public booking flow (`booking-api` edge function):
- When resolving tenant, check `subscription_status`
- If `trial_expired`, return error "This rental company is not currently accepting new bookings"

### 8. Handle activation success redirect
In `AppLayout.tsx` or a useEffect:
- Check URL for `?payment=activation_success`
- Show a success toast "Payment received! Your account is now active."
- The webhook will have already updated the status, so the page will reload normally

### Files to create/modify:
- **New:** `supabase/functions/expire-trials/index.ts`
- **New:** `supabase/functions/activate-tenant-checkout/index.ts`
- **New:** `supabase/functions/notify-manual-payment/index.ts`
- **Modify:** `supabase/functions/stripe-platform-webhook/index.ts` (handle activation)
- **Modify:** `supabase/config.toml` (add new functions)
- **Modify:** `src/components/layout/AppLayout.tsx` (trial_expired banner + limited access)
- **Modify:** `src/components/reservations/ReservationWizard.tsx` (block new reservations)
- **Modify:** `supabase/functions/booking-api/index.ts` (block public bookings)
- **Migration:** Add `trial_expired` to `subscription_status` enum

