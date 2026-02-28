

## Plan: Redesign Hero Booking Calendar with Range Selection & Location Toggle

### What changes

**1. Replace two separate date popovers with a single range calendar popover**
- Remove the two individual pickup/return date pickers (each opening their own calendar)
- Add one "Select Dates" button that opens a popover containing a `DayPicker` in `mode="range"` with `numberOfMonths={2}` (side-by-side months, matching the reference image)
- First click sets pickup date, second click sets return date — both fields update automatically
- Show a summary below the calendar like "X days selected"
- Remove the month/year dropdown caption for this calendar — use the standard prev/next month navigation (matching the reference image style)
- Enforce `minReservationDays` on the range selection
- Disable past dates

**2. Reorganize the form layout**
- **Row 1**: Date range button (full width) — clicking opens the 2-month range calendar
- **Row 2**: Pickup time + Return time (side by side, grid-cols-2)
- **Row 3**: Pickup location (full width, single select)
- **Row 4** (conditional): "Return to a different location" toggle — only shown when tenant has 2+ locations. When toggled on, show a return location dropdown below it
- **Row 5** (conditional): Address input if location requires it
- **Row 6**: Search button

**3. "Return to a different location" toggle**
- Add a `Switch` or clickable text toggle: "Return to a different location"
- Only render this toggle when `locations?.length >= 2`
- When off: return location is auto-set to pickup location (hidden from user)
- When on: show return location select dropdown
- Default state: off

### Files to modify

- **`src/components/booking/BookingSearchForm.tsx`** — full redesign of the form structure: replace two date popovers with one range calendar popover, add `differentReturnLocation` toggle state, conditionally render return location select
- **`src/i18n/locales/en.json`** and **`src/i18n/locales/nl.json`** — add translation keys for "Return to a different location", "days selected", updated date range labels

### Implementation details

- Use `react-day-picker`'s `DateRange` type and `mode="range"` directly (same pattern as `AvailabilityCalendar.tsx`)
- The range calendar popover will use the standard `DayPicker` caption (not the `CustomCaption` with dropdowns) — showing month/year text with chevron nav arrows, matching the reference
- Style the selected range start/end with the dynamic accent color (`hsl(var(--dynamic-accent))`) and range middle with a lighter shade
- On mobile, the 2-month calendar can stack vertically (already handled by DayPicker's responsive classNames)
- The date range button displays both dates when selected: "Feb 9 → Mar 25" format

