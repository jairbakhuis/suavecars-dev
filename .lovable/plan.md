

## Stripe Connect Client Payment Flow

### Overview

Implement a public-facing Stripe Connect checkout so customers can pay tenants directly during booking. The webhook is the **primary reconciliation path**; the confirmation page only shows cosmetic payment status based on URL params.

### Components

#### 1. Edge Function: `stripe-connect-checkout-public` (new)
- No auth required (`verify_jwt = false`).
- Accepts: `tenantId`, `reservationId`, `invoiceId`, `amount`, `customerEmail`, `successUrl`, `cancelUrl`.
- Uses service role to validate reservation exists and belongs to tenant.
- Fetches tenant's `stripe_account_id` and `billing_currency`.
- Creates Stripe Checkout session on tenant's connected account with metadata: `tenant_id`, `reservation_id`, `invoice_id`, `payment_type: "rental"`.
- Returns `{ url, sessionId }`.

#### 2. Edge Function: `stripe-connect-webhook` (new)
- No auth, validates via `stripe-signature` header using a new secret `STRIPE_CONNECT_WEBHOOK_SECRET`.
- Handles `checkout.session.completed` events.
- Reads metadata (`reservation_id`, `invoice_id`, `tenant_id`).
- **Primary reconciliation**: Updates `invoices` table → `payment_status = 'paid'`, `paid_at`, `amount_paid`, `payment_method = 'stripe'`.
- Updates `reservations` table → `status = 'confirmed'` (if pending).
- Idempotent: skips if already paid.
- **Secret needed**: Will need to request `STRIPE_CONNECT_WEBHOOK_SECRET` from user.

#### 3. Update `supabase/config.toml`
- Add `stripe-connect-checkout-public` with `verify_jwt = false`.
- Add `stripe-connect-webhook` with `verify_jwt = false`.

#### 4. Update `Checkout.tsx` — Review step
- Check if tenant has Stripe enabled: look for `enabled_payment_methods` business setting containing `"stripe"`.
- On step 3 (Review), show two buttons:
  - "Book Now" (existing flow — creates reservation, redirects to confirmation)
  - "Pay Now" (creates reservation/invoice first, then calls `stripe-connect-checkout-public`, redirects to Stripe)
- The "Pay Now" button reuses `handleConfirmBooking` logic but after creating the records, invokes the edge function and redirects to `session.url`.
- Success URL: `{origin}/{basePath}/confirmation/{reservationId}?payment=success`
- Cancel URL: `{origin}/{basePath}/checkout?...` (same params to return to review)

#### 5. Update `Confirmation.tsx` — Cosmetic payment badge
- Detect `?payment=success` query param.
- Show a green "Payment Successful" badge alongside the existing confirmation. This is **cosmetic only** — the webhook handles the actual DB update.
- No verification API call needed.

#### 6. `PaymentSettingsTab.tsx` — No changes needed
- Stripe is already a toggleable payment method. When `stripe` is in `enabled_payment_methods` and `stripe_onboarding_complete` is true, the public checkout will show the Pay Now option.

### Data Flow

```text
Customer clicks "Pay Now"
  → Checkout.tsx creates reservation + invoice (status: pending)
  → Calls stripe-connect-checkout-public edge function
  → Redirects to Stripe hosted checkout
  → Customer pays
  → Stripe fires webhook → stripe-connect-webhook
     → invoice.payment_status = 'paid'    ← PRIMARY
     → reservation.status = 'confirmed'
  → Customer redirected to /confirmation/{id}?payment=success
     → Shows cosmetic "Paid" badge         ← SECONDARY
```

### Files to Create/Modify

| File | Action |
|---|---|
| `supabase/functions/stripe-connect-checkout-public/index.ts` | Create |
| `supabase/functions/stripe-connect-webhook/index.ts` | Create |
| `supabase/config.toml` | Add 2 function entries |
| `src/pages/public/Checkout.tsx` | Add "Pay Now" button + Stripe redirect logic |
| `src/pages/public/Confirmation.tsx` | Add cosmetic payment success badge |
| `.lovable/plan.md` | Update with this plan |

### Secret Required
- `STRIPE_CONNECT_WEBHOOK_SECRET` — will request from user before implementing the webhook.

