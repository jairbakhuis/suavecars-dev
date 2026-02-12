

# Fleet Calendar View - Gantt-style Timeline

## Overview
Build a Gantt-style calendar component showing all vehicles as rows with colored horizontal bars for reservations and maintenance blocks. This gives an instant visual overview of fleet utilization.

## Where It Will Be Added

1. **Reservations Page** - New tab toggle (List | Calendar) above the current table. This is the primary location since it's all about reservation scheduling.
2. **Fleet Page** - New "Calendar" tab alongside the existing "Models" and "Vehicles" tabs.

The Dashboard will NOT get the full calendar (too heavy), but could get a small utilization summary in the future.

## Visual Design (matching your reference image)

- **Left frozen columns**: License Plate | Car Model (sticky while scrolling horizontally)
- **Top header**: Date columns with day number + weekday abbreviation
- **Colored bars** spanning reservation periods:
  - Blue = Confirmed
  - Green = Active
  - Yellow/Gold = Pending
  - Gray = Completed
  - Red striped/hatched = Maintenance (vehicle status = "maintenance")
- **Weekend columns**: Slightly shaded background
- **Today**: Highlighted vertical line/border
- **Navigation**: Previous/Next week buttons + "Today" jump button + Week/Month toggle
- **Click a bar**: Opens the ReservationDetailsDialog
- **Maintenance blocks**: When a vehicle has status "maintenance", it shows as a blocked bar across the entire visible date range (since there's no specific maintenance date range on the vehicle record, it spans the full view to indicate unavailability)

## Technical Details

### New Files

**`src/components/reservations/FleetCalendarView.tsx`**
- Main component accepting `vehicles`, `reservations`, and `maintenanceVehicleIds` as props
- Uses CSS Grid for the timeline layout
- Sticky left panel (vehicle info) + scrollable right panel (date grid)
- Calculates bar positions based on reservation start/end dates relative to visible date range
- Handles week/month navigation with `date-fns` (already installed)
- Renders maintenance vehicles as blocked/hatched bars spanning full visible range
- Clicking a reservation bar calls `onReservationClick` callback

### Modified Files

**`src/pages/Reservations.tsx`**
- Import `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` from UI
- Import `FleetCalendarView`
- Wrap the existing content (stats + table + completed toggle) in a "list" tab
- Add a "calendar" tab rendering `FleetCalendarView` with existing `reservations` and `vehicles` data
- Pass vehicles with status "maintenance" as blocked

**`src/pages/Fleet.tsx`**
- Add a third `TabsTrigger` for "Calendar" alongside "Models" and "Vehicles"
- Add `TabsContent` rendering the same `FleetCalendarView`
- Import reservations data via `useReservations` hook

**`src/i18n/locales/en.json`** and **`src/i18n/locales/nl.json`**
- Add keys under a new `calendar` namespace:
  - `calendar.calendarView` / `Kalenderweergave`
  - `calendar.listView` / `Lijstweergave`
  - `calendar.today` / `Vandaag`
  - `calendar.week` / `Week`
  - `calendar.month` / `Maand`
  - `calendar.maintenance` / `Onderhoud`
  - `calendar.blocked` / `Geblokkeerd`
  - `calendar.noVehicles` / `Geen voertuigen`

### Maintenance Blocking Logic
- Vehicles with `status === "maintenance"` will be rendered with a red/orange hatched bar spanning the entire visible date range
- This clearly communicates the vehicle is unavailable without needing a specific maintenance period
- The bar will show a wrench icon and the label "Maintenance" / "Onderhoud"

### Interaction
- Hovering a reservation bar shows a tooltip with: client name, dates, status
- Clicking a reservation bar opens `ReservationDetailsDialog`
- Clicking a maintenance bar shows the vehicle details

