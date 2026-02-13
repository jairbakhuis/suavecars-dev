

# Vehicle Swap Without Affecting Invoice

## Problem
When a car breaks down during a rental, the admin needs to swap the vehicle on the reservation. Currently, changing the vehicle automatically recalculates the daily rate and total amount based on the new vehicle's pricing, which also updates the invoice.

## Solution
Add a "Keep current pricing" toggle that appears when the admin changes the vehicle in the reservation edit form. When enabled, the original daily rate and total amount are preserved -- only the vehicle reference changes.

## How It Works

1. **Detect vehicle change**: When the admin selects a different vehicle in the edit form, show a "Keep current pricing" switch (enabled by default).
2. **Save logic**: If the toggle is on, use the existing `reservation.daily_rate` instead of the new vehicle's rate, and skip the total recalculation.
3. **Invoice stays untouched**: Since the `useUpdateReservation` hook only updates the invoice when `total_amount` or `daily_rate` changes, keeping them the same means the invoice is not affected.

## Technical Details

**File: `src/components/reservations/details/ReservationDetailsTab.tsx`**

1. Add a `keepPricing` state (default: `true`), shown only when the selected vehicle differs from the original.

2. In the vehicle selector area, add a Switch component below:
   - Label: "Keep current pricing (vehicle swap)"
   - Only visible when `editData.vehicle_id !== reservation.vehicle_id`

3. In `handleSave`, change line 140:
   ```
   // Before:
   const dailyRate = selectedVehicle?.car_models?.daily_rate || reservation.daily_rate;
   
   // After:
   const vehicleChanged = editData.vehicle_id !== reservation.vehicle_id;
   const dailyRate = (vehicleChanged && keepPricing)
     ? reservation.daily_rate
     : (selectedVehicle?.car_models?.daily_rate || reservation.daily_rate);
   ```

4. When `keepPricing` is true and only the vehicle changed (dates unchanged), preserve `reservation.total_amount` as-is.

This is a small, focused change -- one new state variable, one conditional UI element, and a small tweak to the save logic.

