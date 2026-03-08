

# Coupon Reporting & Analytics

## What we have now
- `reservations` table already has `coupon_id`, `coupon_code`, `coupon_discount_amount`, `subtotal_before_discount` columns
- `coupons` table has `usage_count` per coupon
- The Coupons page is a flat list with no summary stats

## Plan

### 1. Add summary stat cards to the Coupons page
Add a row of stat cards at the top of `/coupons` (using the existing `StatCard` component), showing:
- **Total Coupons** — count of all coupons (active count as subtitle)
- **Times Used** — sum of all `usage_count` across coupons
- **Total Discount Given** — sum of `coupon_discount_amount` from all non-cancelled reservations that have a coupon applied (queried from reservations)
- **Avg Discount per Use** — total discount / times used

### 2. Create a `use-coupon-stats` hook
A new hook that queries reservations with coupon data to compute:
- Total discount amount given (sum of `coupon_discount_amount` where coupon is applied, non-cancelled)
- Number of reservations with coupons
- Breakdown per coupon code (code, times used, total discount amount)
- This uses the existing `useReservations` data already loaded, or a dedicated lightweight query

### 3. Add a "Coupon Performance" table/card below the stats
A card showing per-coupon performance ranked by total discount given:
- Columns: Code, Times Used, Total Discount, Avg Discount, Status
- Sorted by total discount descending
- This is derived by joining coupon list data with reservation coupon data

### 4. Optionally add a coupon discount stat to the Dashboard
Add `totalCouponDiscounts` to the dashboard financials computation (from reservations with `coupon_discount_amount > 0`). This could appear as a subtitle on the income card or as an additional insight.

## Files to change
- **New**: `src/hooks/use-coupon-stats.ts` — hook querying reservation coupon aggregates
- **Edit**: `src/pages/Coupons.tsx` — add stat cards row and performance breakdown card
- **Edit**: `src/pages/Dashboard.tsx` — optionally surface coupon discount total in financials
- **Edit**: `src/i18n/locales/en.json` + `nl.json` — add translation keys for coupon stats labels

## Technical notes
- Stats are computed client-side from existing reservation data (already fetched with coupon fields) plus the coupons list — no new DB tables or migrations needed
- The hook will query reservations filtered to `coupon_discount_amount > 0` and aggregate by `coupon_code`
- Uses `useCurrency` for formatting, matching dashboard patterns

