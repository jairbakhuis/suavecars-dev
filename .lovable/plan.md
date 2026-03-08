

## Plan: Add Vehicle Occupancy Report to Dashboard

### Overview
Add an occupancy percentage breakdown per vehicle (and grouped by car model) to the dashboard, alongside the existing revenue breakdown. The occupancy calculates what percentage of days in the selected period each vehicle was rented or in maintenance vs. total days available.

### Calculation Logic
For each vehicle, using the current month as the period:
- **Rented days**: Count days covered by non-cancelled reservations (overlapping days within the period)
- **Maintenance days**: Count days the vehicle had status "maintenance" — approximated from maintenance records' service dates, or from reservations where vehicle was unavailable. Since we don't track maintenance date ranges in the DB, we'll use the vehicle's current `status === 'maintenance'` as a flag and count maintenance records' service dates as single-day events
- **Total days in period**: Days in the current month (up to today if current month)
- **Occupancy % = (rented days + maintenance days) / total days × 100**

### Technical Changes

**1. New component: `src/components/dashboard/DashboardOccupancyBreakdown.tsx`**
- Similar accordion structure to `DashboardRevenueBreakdown`
- Shows per-model occupancy (average across vehicles) with expand to see per-vehicle
- Each vehicle row shows: license plate, rented days, maintenance days, occupancy % with a progress bar
- Color coding: green (>75%), yellow (50-75%), red (<50%)

**2. Update `src/pages/Dashboard.tsx`**
- Add a `useMemo` block to calculate occupancy data per vehicle:
  - For each vehicle, iterate through non-cancelled reservations, count overlapping days within the current month
  - Use maintenance records to count maintenance days (service_date within period)
  - Calculate occupancy percentage
- Group by car model (same pattern as `modelFinancials`)
- Pass data to new `DashboardOccupancyBreakdown` component
- Render it below the revenue breakdown

**3. Data structure passed to component:**
```text
ModelOccupancy {
  modelId, brand, model,
  avgOccupancy: number,
  vehicles: [{
    vehicleId, licensePlate,
    rentedDays, maintenanceDays, totalDays,
    occupancy: number (percentage)
  }]
}
```

### UI Layout
The new card will appear below the Revenue Breakdown card, with the same accordion expand/collapse pattern. Each model row shows the model name, vehicle count, and average occupancy badge. Expanded view shows per-vehicle bars.

