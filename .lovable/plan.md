
# Platform Upgrade: God Mode Access, Smart Auto-Invoicing, Per-Tenant Currency & Stripe

## Overview

This plan covers four major platform improvements:
1. **God Mode** — super admins can enter any tenant's admin panel directly from the Tenant Management page
2. **Smart Auto-Invoicing** — monthly invoices generated based on the *peak vehicle count* tracked throughout the month (so tenants can't avoid charges by removing vehicles)
3. **Per-Tenant Billing Currency** — each tenant chooses USD ($5.60/vehicle) or XCG (10 XCG/vehicle)
4. **Stripe Integration** — platform can collect invoice payments via Stripe

---

## Feature 1: God Mode (Impersonation Access)

### How it works
Super admins are already authenticated globally. The `ProtectedRoute` component currently blocks access if you don't have a membership in a specific tenant. We need to allow super admins to bypass this check so they can navigate to `/:slug/admin` and be let in automatically.

### Changes required

**`src/components/auth/ProtectedRoute.tsx`**
- Add a bypass: if `isSuperAdmin === true`, always render children regardless of `tenantMemberships` — no new auth needed, the super admin is already logged in.

**`src/pages/platform/TenantManagement.tsx`**
- Add a new icon button (e.g., `LogIn` icon) next to the existing trash icon in each tenant row
- Clicking it navigates to `/{tenant.slug}/admin` — the super admin is now "inside" the tenant dashboard

That's it. Since super admins bypass ProtectedRoute, they will land directly in the tenant admin. A clear visual indicator (banner) in `AppLayout` will show "Viewing as Platform Admin" so it's obvious you're in god mode.

**`src/components/layout/AppLayout.tsx`**
- Detect if `isSuperAdmin && currentTenantId !== user's own tenant` and show a dismissible yellow banner at the top: "You are viewing this tenant as Platform Admin. [Back to Platform]"

---

## Feature 2: Smart Auto-Invoicing (Peak Vehicle Tracking)

### The Problem
If we invoice based on the current vehicle count at the time of invoice generation, tenants could delete vehicles at the end of the month to pay less. We need to track the **highest vehicle count seen during the billing month**.

### Database Changes

**New table: `tenant_vehicle_snapshots`**
```text
id            | uuid    | PK
tenant_id     | uuid    | FK → tenants
snapshot_date | date    | NOT NULL
vehicle_count | integer | NOT NULL
created_at    | timestamp
```
RLS: Super admins can manage, read only from platform functions.

**New column on `tenants`**
- `billing_currency` | text | Default: `'USD'`

**New column on `platform_invoices`**
- `currency` | text | Default: `'USD'`

### Auto-snapshot mechanism
A daily snapshot is captured via a **Supabase Edge Function** (`snapshot-vehicle-counts`) scheduled using `pg_cron`. It runs every day at midnight and records the current vehicle count for every tenant.

When generating an invoice for a billing period, the system queries `tenant_vehicle_snapshots` for the MAX vehicle count within that period — this is the billable count.

### Invoice Generation Logic Update
`use-platform-invoices.ts` → `useGeneratePlatformInvoice`:
- Instead of live vehicle count, query `MAX(vehicle_count)` from `tenant_vehicle_snapshots` for the given `billing_period_start` to `billing_period_end`
- Falls back to live count if no snapshots exist for that period (for the first month)
- Use the tenant's `billing_currency` to apply correct rate:
  - USD: $5.60/vehicle (flat, no tiers for simplicity with dual-currency)
  - XCG: 10 XCG/vehicle
- Store `currency` on the invoice

### Auto-generate invoices monthly
Add a second edge function `auto-generate-invoices` that runs on the 1st of each month via `pg_cron`. It:
1. Gets all active/trial tenants
2. For each tenant, calculates the previous month's peak vehicle count from snapshots
3. Creates a platform invoice automatically

---

## Feature 3: Per-Tenant Billing Currency

### Database
Add `billing_currency` TEXT column (default `'USD'`) to the `tenants` table.

### UI Changes

**`src/pages/platform/TenantManagement.tsx`**
- Add a "Currency" column in the tenants table
- Each row shows a toggle/select between `USD` and `XCG` — inline editable just like the custom domain

**`src/components/platform/GenerateInvoiceDialog.tsx`**
- Show the tenant's billing currency
- Calculate and display the correct rate and total based on selected currency
- USD: $5.60/vehicle | XCG: 10/vehicle

**`src/pages/platform/PlatformInvoices.tsx`**
- Display currency next to the total amount (e.g., "$56.00 USD" or "100 XCG")

**`src/hooks/use-platform-invoices.ts`**
- Update `getUnitPrice()` to accept currency parameter
- Update invoice generation to read tenant's `billing_currency` and store it on the invoice

---

## Feature 4: Stripe Integration

We'll use Lovable's built-in Stripe integration for one-time invoice payments.

### Flow
1. Platform admin views a pending invoice
2. Clicks "Send Payment Link" — generates a Stripe Checkout Session for the invoice amount
3. Tenant receives (or is sent) a payment URL
4. After payment, a Stripe webhook updates the invoice to `paid`

### Changes
- Enable Stripe via the Stripe tool
- Edge function `create-platform-invoice-checkout`: takes `invoice_id`, creates a Stripe Checkout Session with the correct amount and currency, returns the URL
- Edge function `stripe-platform-webhook`: handles `checkout.session.completed` and marks the invoice as paid
- UI button "Send Payment Link" / "Pay Now" on pending invoices in `PlatformInvoices.tsx`

---

## Technical Summary of Changes

### Database Migrations
1. Add `billing_currency TEXT DEFAULT 'USD'` to `tenants`
2. Add `currency TEXT DEFAULT 'USD'` to `platform_invoices`
3. Create `tenant_vehicle_snapshots` table with RLS
4. Enable `pg_cron` and `pg_net` extensions
5. Schedule daily snapshot cron job
6. Schedule monthly auto-invoice cron job

### New Edge Functions
- `snapshot-vehicle-counts` — daily cron to record vehicle counts per tenant
- `auto-generate-invoices` — monthly cron to create platform invoices
- `create-platform-invoice-checkout` — creates Stripe Checkout Session
- `stripe-platform-webhook` — handles Stripe payment webhooks

### Modified Files
- `src/components/auth/ProtectedRoute.tsx` — super admin bypass
- `src/pages/platform/TenantManagement.tsx` — god mode button + currency column
- `src/components/layout/AppLayout.tsx` — god mode banner
- `src/hooks/use-platform-invoices.ts` — peak count logic, currency-aware pricing
- `src/components/platform/GenerateInvoiceDialog.tsx` — currency-aware preview
- `src/pages/platform/PlatformInvoices.tsx` — currency display + payment link button
- `src/hooks/use-tenants.ts` — include `billing_currency` in queries/updates

### Sequencing
1. Database migrations first (schema changes)
2. God mode (quick, no backend)
3. Billing currency per tenant
4. Smart snapshot system + auto-invoicing (edge functions + cron)
5. Stripe integration last (depends on invoice system being ready)
