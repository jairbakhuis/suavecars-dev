

## Smart Setup Wizard for New Tenants

### Summary

Build a multi-step setup wizard that appears only for newly registered tenants. It asks business-type questions and auto-configures settings based on answers, replacing the current checklist-style onboarding for new tenants while leaving existing tenants completely unaffected.

### How New vs Existing Tenants Are Separated

Add a `setup_wizard_completed` boolean column (default `false`) to the `tenants` table, then immediately set it to `true` for all existing tenants via a migration. New tenants created after the migration will default to `false` and see the wizard. Once the wizard is completed or skipped, it flips to `true` and never shows again.

### Wizard Flow

The wizard appears as a full-screen overlay (similar to the agreement dialog) immediately after login redirect, before the admin dashboard loads. It consists of 5-6 concise steps:

```text
Step 1: Business Basics
  - Business location/country (pre-selects currency, tax defaults)
  - "Do your rates include tax?" (yes/no)
  - Tax percentage (pre-filled based on country)

Step 2: Fleet & Pricing
  - "Do you offer weekly/monthly discounts?" (yes/no)
  - "Do you charge a security deposit?" (yes/no → amount)
  - "Do you require a minimum rental period?" (yes/no → days)

Step 3: Locations & Delivery
  - "How many pickup locations do you have?" (1 / multiple)
  - Quick-add first location name + address
  - "Do you offer delivery to customer address?" (yes/no)

Step 4: Extras & Add-ons
  - "Do you offer rental extras like GPS, child seats?" (yes/no)
  - If yes: checkboxes for common extras (GPS, Child Seat, WiFi, Additional Driver)
  - Auto-creates selected extras with sensible default prices

Step 5: Communication
  - "How do you prefer to communicate with customers?" (Email / WhatsApp / Both)
  - "Do you want automated pickup reminders?" (yes/no)

Step 6: Review & Finish
  - Summary of what was configured
  - "You can always change these in Settings"
  - Complete button
```

### Technical Approach

**Database migration:**
- Add `setup_wizard_completed boolean NOT NULL DEFAULT false` to `tenants`
- Run `UPDATE tenants SET setup_wizard_completed = true` for all existing rows

**New files:**
- `src/components/onboarding/SetupWizard.tsx` — full-screen multi-step wizard component
- `src/hooks/use-setup-wizard.ts` — manages wizard state, reads tenant flag, writes settings on completion

**Modified files:**
- `src/pages/platform/LoginRedirect.tsx` — after agreement check, if `setup_wizard_completed = false`, show wizard instead of navigating to dashboard
- `src/contexts/TenantContext.tsx` — expose `setup_wizard_completed` from tenant data

**Auto-configuration logic** (runs on wizard completion):
- Upserts `business_settings` rows for: `tax_rate`, `rates_include_tax`, `currency`, `deposit_enabled`, `deposit_amount`, `min_rental_days`, `communication_preference`
- Creates `pickup_locations` rows if location data was provided
- Creates `rental_extras` rows for selected common extras with default pricing
- Creates a `communication_reminders` row if reminders were enabled
- Sets `tenants.setup_wizard_completed = true`

**Existing onboarding guide** remains as-is for any remaining manual steps (contract template, car models, vehicles, first reservation) — the wizard handles the settings-heavy configuration, and the checklist guides the operational steps after.

### What Does Not Change
- Existing tenants see no difference (flag set to `true` on migration)
- Current onboarding checklist continues to work alongside the wizard
- No changes to the public booking flow, invoices, or any other features
- No changes to the register-tenant edge function

