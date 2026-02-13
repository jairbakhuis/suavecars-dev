

# Revamp Invoices Overview

## Current State
The invoices page has basic stat cards (Paid/Pending/Overdue) with hardcoded `$` formatting, a flat data table, and a create dialog. It works but lacks visual hierarchy and quick insights for admins.

## Proposed Changes

### 1. Enhanced Summary Cards (4 cards)
Replace the current 3 simple stat boxes with 4 proper `StatCard` components using the currency formatter:
- **Total Revenue** -- sum of all invoice totals, with count subtitle
- **Paid** -- total paid amount (green)
- **Pending / Partial** -- outstanding amount (amber)
- **Overdue** -- overdue amount (red), with count of overdue invoices

### 2. Add "fuel" to invoice type filter
The filter options currently only list "Rental" and "Damage". Add "Fuel" to match the recently added fuel invoice type.

### 3. Tabbed view by invoice type
Add tabs above the table: **All**, **Rental**, **Damage**, **Fuel** -- so admins can quickly focus on a specific category without using the dropdown filter. The selected tab pre-filters the data before table filters apply.

### 4. Recent activity section
Add a small "Recent Invoices" card below the stats showing the last 5 invoices with quick status indicators (colored dots), amount, and client name. Clicking opens the details dialog. This gives admins an at-a-glance view without scrolling to the table.

### 5. Improved table columns
- Add a **Due Date** column (currently missing from the table but exists in the data)
- Show the invoice type with a colored icon (green for rental, red for damage, amber for fuel) for quicker scanning
- Use `formatCurrency` in stat cards instead of hardcoded `$`

## Technical Details

### File: `src/pages/Invoices.tsx`
- Import `StatCard` from `@/components/ui/stat-card`
- Import `Tabs, TabsList, TabsTrigger` from `@/components/ui/tabs`
- Import `Fuel` icon from lucide-react
- Replace the 3 inline stat divs (lines 810-838) with 4 `StatCard` components using `formatCurrency`
- Add `fuel` to the `invoiceFilters` type options (line 79)
- Add a `activeTab` state for the type tabs (All/Rental/Damage/Fuel)
- Pre-filter data through the active tab before passing to `TableFilters`
- Add a "Recent Invoices" card between stats and table showing the latest 5 invoices
- Add "Due Date" column to the columns array
- Update fuel badge color to use `"secondary"` variant with amber styling

### File: `src/i18n/locales/en.json` and `nl.json`
- Add translation keys for new labels: "Total Revenue", "Recent Invoices", "All Types", "Fuel" type label

No database or backend changes needed -- this is purely a UI/UX improvement using existing data.

