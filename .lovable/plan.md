

# Mobile Responsiveness Fix

## Overview
Fix mobile responsiveness issues across the entire admin application, focusing on overlapping elements, cramped grid layouts in dialogs, table overflow, the onboarding guide, and the header/navigation z-index conflicts.

## Issues Identified

1. **Vehicle table columns overflow** -- The vehicles table has 7 columns (License Plate, Model, Color, Mileage, Maintenance, Status, Actions) which forces horizontal scrolling on mobile. The actions column with 4 icon buttons gets cut off.

2. **Dialog form grids don't collapse on mobile** -- Fleet page dialogs use `grid-cols-3` and `grid-cols-4` without responsive breakpoints, making form fields tiny on small screens.

3. **Onboarding guide covers content on mobile** -- The fixed bottom-right panel at `w-80` (320px) takes up the entire mobile screen width, blocking interaction.

4. **Reservation details dialog tabs** -- `grid-cols-4` on the TabsList doesn't wrap on mobile, making tab labels unreadable.

5. **Invoice form grids** -- `grid-cols-3` without responsive prefix.

6. **Vehicle inspection tabs** -- `grid-cols-3` TabsList in VehicleReturnInspection.

7. **Various stat/info grids** -- Some `grid-cols-3` and `grid-cols-4` layouts in VehiclePickupReturn, VehicleInsuranceTab, VehicleRoadTaxTab, etc.

8. **Header sticky z-index** -- The sticky header at `z-30` can conflict with dropdown menus on mobile.

## Changes

### 1. Fleet.tsx -- Dialog form grids
- Change `grid-cols-3` (line 588) to `grid-cols-1 sm:grid-cols-3`
- Change `grid-cols-4` (line 683) to `grid-cols-2 sm:grid-cols-4`
- Change `grid-cols-2` in vehicle dialog (lines 819, 840) -- these are fine at 2 cols

### 2. OnboardingGuide.tsx -- Mobile adaptation
- Change the floating panel width from `w-80` to `w-[calc(100vw-2rem)] sm:w-80`
- Adjust max-height for mobile
- Position: keep `bottom-4 right-4` but ensure it doesn't overflow on small screens

### 3. ReservationDetailsDialog.tsx -- Tab grid
- Change `grid-cols-4` TabsList to `grid-cols-2 sm:grid-cols-4`

### 4. VehicleReturnInspection.tsx -- Tab grid
- Change `grid-cols-3` TabsList to responsive

### 5. Invoices.tsx -- Form grids
- Change `grid-cols-3` (line 523) to `grid-cols-1 sm:grid-cols-3`

### 6. VehiclePickupReturn.tsx -- Info grids
- Change `grid-cols-3` (line 579) to `grid-cols-1 sm:grid-cols-3`
- Change `grid-cols-4` (line 637) to `grid-cols-2 sm:grid-cols-4`

### 7. VehicleInsuranceTab.tsx and VehicleRoadTaxTab.tsx
- Change `grid-cols-3` to `grid-cols-1 sm:grid-cols-3`

### 8. MaintenanceRecordDialog.tsx
- Change `grid-cols-3` (line 333) to `grid-cols-1 sm:grid-cols-3`

### 9. DataTable.tsx -- Mobile table improvements
- Add `whitespace-nowrap` to table cells to prevent awkward text wrapping
- Reduce cell padding on mobile: change `p-4` to `p-2 sm:p-4`
- Reduce header height on mobile: `h-10 sm:h-12`

### 10. DialogContent -- Mobile scroll support
- Add `max-h-[90vh] overflow-y-auto` to ensure large dialogs are scrollable on mobile

### 11. Fleet.tsx -- Hide less important columns on mobile
- Hide Color, Mileage, and Maintenance columns on mobile using a `hidden sm:table-cell` class

### 12. ExtrasSettingsTab.tsx
- Change `sm:grid-cols-4` to `grid-cols-2 sm:grid-cols-4`

### 13. BookingSearchForm.tsx
- Already has responsive breakpoints, looks fine

## Files to Modify
- `src/pages/Fleet.tsx`
- `src/pages/Invoices.tsx`
- `src/components/onboarding/OnboardingGuide.tsx`
- `src/components/reservations/ReservationDetailsDialog.tsx`
- `src/components/fleet/VehicleReturnInspection.tsx`
- `src/components/fleet/MaintenanceRecordDialog.tsx`
- `src/components/fleet/VehicleInsuranceTab.tsx`
- `src/components/fleet/VehicleRoadTaxTab.tsx`
- `src/components/reservations/VehiclePickupReturn.tsx`
- `src/components/settings/ExtrasSettingsTab.tsx`
- `src/components/ui/data-table.tsx`
- `src/components/ui/dialog.tsx`
- `src/components/ui/table.tsx`

