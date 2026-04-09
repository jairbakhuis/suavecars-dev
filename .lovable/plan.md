

# Tax Overview in Analytics

## Overview
Add a new **Tax** tab to the Analytics page that gives tenants a clear summary of how much tax they owe for a selected period. It pulls data from the `invoices` table (`tax_amount` column) filtered by the analytics date range, grouped by time interval and invoice type.

## Plan

### 1. Extend `use-analytics.ts` — add `useTaxAnalytics` hook
- Query `invoices` table for the selected tenant and date range, fetching `id`, `tax_amount`, `total_amount`, `invoice_type`, `payment_status`, `paid_at`, `created_at`
- Calculate:
  - **Total tax collected** (sum of `tax_amount` on paid invoices)
  - **Total tax pending** (sum of `tax_amount` on pending/partial invoices)
  - **Tax by invoice type** (rental, damage, fuel, settlement, sale)
  - **Tax over time** (time series grouped by granularity)
  - **Data table** with per-period breakdown (date, paid invoices count, revenue, tax amount)
- Return all aggregated data

### 2. Create `src/components/analytics/TaxTab.tsx`
- KPI cards: Total Tax Collected, Tax Pending, Effective Tax Rate (total tax / total revenue %)
- Line/bar chart: tax collected over time
- Pie chart: tax by invoice type
- Paginated data table with per-period rows
- CSV export via `setExportFn`
- Loading skeleton and empty state

### 3. Update `src/pages/Analytics.tsx`
- Import `TaxTab`, add a "Tax" tab trigger and content

### Files to modify
- `src/hooks/use-analytics.ts` — new `useTaxAnalytics` hook
- `src/components/analytics/TaxTab.tsx` — new file
- `src/pages/Analytics.tsx` — add tab

