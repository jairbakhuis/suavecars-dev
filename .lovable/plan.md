

# Improve P/R Inspections Tab -- Side-by-Side Check-In / Check-Out Tiles

## Summary

Replace the flat inspection list in the "P/R" tab (lines 640-749) with reservation-grouped cards showing **Check-In (left)** and **Check-Out (right)** tiles side by side, sorted by most recent check-out first.

## File Changes

### `src/components/fleet/VehicleDetailsDialog.tsx`

**Import changes (line 1):**
- Add `useMemo` to the React import

**Add reservations data (after line 75):**
- Call `useReservations()` to get reservation data for cross-referencing (already imported, just not called)

**Add fuel level index helper (after `fuelLevelLabel`, ~line 160):**
- Add `fuelLevelIndex` function mapping fuel levels to numeric values (0-8) for computing deltas

**Replace lines 640-749 (inspections TabsContent) with:**

1. **`useMemo` to group inspections by `reservation_id`:**
   - Group `vehicleInspections` into a map of `{ checkIn, checkOut }` per reservation
   - Cross-reference with reservations data to get reservation number, client name, dates
   - Sort groups by check-out `inspected_at` descending (most recent first)

2. **Render grouped cards:**
   - Each card has a header: reservation number, client name, date range
   - Two tiles side by side in a `grid grid-cols-2`:
     - **Left tile: Check-In** (return inspection) -- green accent
     - **Right tile: Check-Out** (pickup inspection) -- blue accent
   - Each tile shows: date, mileage, fuel level, exterior/interior condition, notes
   - If one inspection is missing, show a "Pending" placeholder tile
   - **Delta summary row** below tiles: km driven (check-in mileage minus check-out mileage), fuel difference (in eighths)

3. **Edge cases:**
   - Only check-out exists → Check-In tile shows "Pending return"
   - Only check-in exists → Check-Out tile shows "N/A"
   - Inspection without a matching reservation → show with reservation ID as fallback header

No other tabs, hooks, or sections of the component are modified.

## No Database Changes

All required data exists in `vehicle_inspections` and `reservations` tables.

