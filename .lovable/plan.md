

# Accrual-Based Tax Reporting

## Problem
The current tax report groups tax by **invoice creation date**. Tax authorities require tax to be reported based on **when the rental service was delivered** (accrual basis). A rental spanning April 20 → May 3 must split its revenue and tax across both months proportionally.

## Approach — Client-Side Computation (No New Table)

Rather than creating a physical `tax_allocations` database table (which would need triggers for every reservation change), the tax analytics hook will **compute daily allocations on the fly** from existing reservation + invoice data. This is simpler, always consistent, and requires no migrations.

### How It Works

1. **Fetch all reservations** that overlap the selected date range (where `start_date` < range end AND `end_date` > range start), along with their linked invoices and the tenant's tax settings (`tax_rate`, `rates_include_tax`).

2. **For each reservation with a rental invoice:**
   - Calculate total rental days from `start_date` to `end_date`
   - Calculate daily revenue = `invoice.total_amount / rental_days`
   - For tax-inclusive: daily tax = `daily_revenue / (1 + rate) * rate`
   - For tax-exclusive: daily tax = `daily_revenue * rate`
   - Allocate each day's revenue and tax to its calendar month

3. **For non-rental invoices** (damage, fuel, settlement): keep current behavior — allocate to the invoice date since these are point-in-time services.

4. **Aggregate** daily allocations by the selected granularity (daily/weekly/monthly) to produce time series, KPIs, and data table.

5. **Collected vs Pending** is determined by the invoice's `payment_status` — if paid, the allocated tax counts as "collected"; if pending, it counts as "pending".

### Edge Cases Handled
- **Cross-month rentals**: Automatically split by the daily allocation logic
- **Early returns** (`actual_return_date`): Use actual return date instead of `end_date` when available
- **Long-term rentals**: Same daily proration logic applies
- **Prepaid invoices**: Payment status doesn't change allocation period, only collected/pending classification

## Files to Modify

### 1. `src/hooks/use-analytics.ts` — Rewrite `useTaxAnalytics`
- Fetch reservations overlapping the date range (not invoices by `created_at`)
- Join with invoices to get totals and payment status
- Fetch `tax_rate` and `rates_include_tax` from `business_settings`
- Implement daily proration loop: for each rental day within the report range, compute revenue and tax
- Non-rental invoices allocated by `created_at` as before
- Aggregate into existing `TaxAnalyticsData` shape (no interface changes needed)

### 2. `src/components/analytics/TaxTab.tsx` — Minor label updates
- Change "Paid Invoices" column to "Reservations" since we're now counting by service period
- Add tooltip or subtitle explaining accrual-based allocation
- CSV export headers updated accordingly

## What Does NOT Change
- No database migration needed
- No changes to invoice creation, PDF generation, or payment logic
- No changes to any existing hooks beyond `useTaxAnalytics`
- The `TaxTab` UI structure stays the same (KPI cards, charts, table)

