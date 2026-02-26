

## Dual Currency Plan

### Current State
- `useXcgConversion` hook is hardcoded to always show XCG as secondary currency when base is not XCG
- Used in: Dashboard financial summary, Invoices page (stat cards + table), and dashboard tiles
- Exchange rates are already configurable per currency in General Settings
- No toggle exists for tenants to enable/disable dual currency display

### Plan

#### 1. Add dual currency settings to General Settings
In `GeneralSettingsTab.tsx`, add a new section in the Currency Settings card:
- A **Switch** to enable/disable dual currency (`dual_currency_enabled` business setting)
- When enabled, show a **Select** dropdown with the other 2 currencies (excluding the base currency) to pick the secondary display currency (`dual_currency_code` setting)
- Auto-save on toggle/change, following existing patterns

#### 2. Refactor `useXcgConversion` into `useDualCurrency`
Rename and generalize `src/hooks/use-xcg-conversion.ts` to `src/hooks/use-dual-currency.ts`:
- Read `dual_currency_enabled` and `dual_currency_code` from business settings
- If disabled or base currency equals dual currency, return `{ showDual: false, formatDual: () => "" }`
- If enabled, look up `exchange_rate_{code}` setting (with fallback defaults) and format using the selected secondary currency
- Export as `useDualCurrency()` returning `{ showDual, formatDual, dualCurrencyCode }`

#### 3. Update all consumers
Replace `useXcgConversion` references with `useDualCurrency`:
- `src/components/dashboard/DashboardFinancialSummary.tsx` — dashboard tiles (income, costs, profit)
- `src/pages/Invoices.tsx` — stat cards and table columns
- Keep the same `secondaryValue` pattern on `StatCard`

#### 4. Update Invoice PDF generator
In `src/lib/invoice-pdf-generator.ts`:
- Accept optional `dualCurrencyCode` and `dualCurrencyRate` in `InvoicePDFData`
- When present, render converted amounts in parentheses next to the base currency amounts in the totals section

#### 5. Update email edge function
In `supabase/functions/send-reservation-email/index.ts`:
- Read `dual_currency_enabled` and `dual_currency_code` from business settings
- If enabled, calculate and append dual currency amounts in the confirmation email summary HTML

#### 6. Update inspection email edge function
In `supabase/functions/send-inspection-email/index.ts`:
- Same pattern: read dual currency settings, append converted amounts where financial summaries appear

### Technical Details

**New business settings keys:**
- `dual_currency_enabled`: `"true"` / `"false"` (default `"false"`)
- `dual_currency_code`: e.g. `"XCG"`, `"USD"`, `"EUR"`

**Backward compatibility:** The old hardcoded XCG behavior is replaced. Existing tenants who relied on it will need to enable dual currency and select XCG in settings. Since this is a configurable feature, it defaults to off.

**Exchange rate reuse:** The existing `exchange_rate_{CODE}` settings are already in place and will be reused — no new rate storage needed.

