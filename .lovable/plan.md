

## Plan: Operational Buffer Time Between Rentals

### Problem
Currently, availability checks only look at reservation date/time overlaps. Two back-to-back reservations on the same vehicle are allowed even if there's no time for cleaning/inspection between them. Additionally, buffer time that extends past closing hours should make the vehicle unavailable until the next opening.

### Solution
Add a new business setting `operational_buffer_hours` (default: 0) that defines the minimum hours between a vehicle's return and its next availability. All availability checks will extend each existing reservation's `end_date` by the buffer amount, and if the buffered time falls outside opening hours, push availability to the next opening.

### Settings (no DB migration needed)
New `business_settings` key: `operational_buffer_hours` with a numeric value (e.g. "4"). Added via the existing `useUpdateBusinessSetting` pattern in `GeneralSettingsTab`.

### Files to modify

**1. `src/components/settings/GeneralSettingsTab.tsx`**
- Add a new card/field for "Operational Buffer Time" (hours input, 0-24)
- Auto-save on blur like other numeric settings
- Add help text explaining the feature

**2. `src/i18n/locales/en.json` + `nl.json`**
- Add translation keys for the buffer time setting label, description, and help text

**3. `src/hooks/use-public-data.ts`** — all availability hooks
- `useVehicleAvailability`: extend each reservation's `end_date` by buffer hours before overlap check; if buffered end falls past location closing time, extend to next day opening
- `useCarModelAvailability`: same buffer logic
- `useAvailableCarModels`: same buffer logic
- `usePublicReservations`: return raw data (buffer applied by consumers)
- Each hook will need to fetch `operational_buffer_hours` from business_settings and optionally location closing/opening times

**4. `src/hooks/use-car-model-calendar.ts`**
- Apply buffer to reservation end times when calculating daily availability

**5. `src/components/reservations/wizard/ReservationDetailsStep.tsx`**
- `getAvailableVehicles()`: apply buffer + opening hours logic when checking conflicts

**6. `supabase/functions/booking-api/index.ts`**
- `handleGetVehicles`, `handleCheckAvailability`, `handleCreateBooking`: fetch tenant's `operational_buffer_hours` setting and apply buffer to conflict detection queries

### Buffer + Opening Hours Logic (shared utility)

```text
function getBufferedEndTime(reservationEnd, bufferHours, closingTime, openingTime):
  bufferedEnd = reservationEnd + bufferHours
  
  if closingTime exists:
    closingToday = reservationEnd.date + closingTime
    if bufferedEnd > closingToday:
      // Vehicle won't be ready before close → next day opening
      bufferedEnd = nextDay + openingTime
  
  return bufferedEnd
```

Create a shared utility `src/lib/buffer-utils.ts` with this function, used by both admin wizard and public hooks.

### Summary of changes
1. **Edit** `GeneralSettingsTab.tsx` — add buffer hours input
2. **Create** `src/lib/buffer-utils.ts` — shared buffer calculation utility
3. **Edit** `use-public-data.ts` — apply buffer in all availability hooks
4. **Edit** `use-car-model-calendar.ts` — apply buffer in calendar availability
5. **Edit** `ReservationDetailsStep.tsx` — apply buffer in admin wizard
6. **Edit** `booking-api/index.ts` — apply buffer in API availability checks
7. **Edit** `en.json` + `nl.json` — add translation keys

