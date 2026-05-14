## Goal
Give every tenant exactly one "Placeholder Vehicle" — an internal-only stand-in usable when reassigning reservations and no real vehicle is available. It must be invisible to customers and excluded from financials/analytics, and it must never trigger overlap conflicts.

## Approach
Mark the dummy with a single boolean flag `is_placeholder` on `vehicles`. One flag, threaded through the right filters — much simpler than a separate table or special vehicle type.

## Database (1 migration)
- `ALTER TABLE vehicles ADD COLUMN is_placeholder boolean NOT NULL DEFAULT false`
- Partial unique index: one placeholder per tenant
  `CREATE UNIQUE INDEX vehicles_one_placeholder_per_tenant ON vehicles(tenant_id) WHERE is_placeholder = true`
- Update `is_vehicle_available()` to short-circuit `true` for any vehicle where `is_placeholder = true` (always available, no overlap checks).
- Backfill: insert one placeholder per existing tenant using a hidden `car_model` ("Internal — Placeholder", `daily_rate = 0`) per tenant, plate `PLACEHOLDER`, status `available`.

## Auto-provisioning
- Add a step to `register-tenant` edge function that creates the placeholder car model + vehicle right after tenant creation (mirrors the welcome-email pattern).

## Frontend filtering rules
A small helper `isPlaceholder(v)` + consistent filtering in:

**Hide entirely:**
- Public booking widget, Vehicle list, Vehicle details, Availability calendar (`use-public-data`, `useCarModels` for public, `BookingSearchForm`, `AvailabilityCalendar`)
- Analytics tabs: Fleet, FleetEconomics, Revenue, Mileage, Overview, Geography (filter in `use-analytics`, `use-mileage-analytics`, `use-geography-analytics`)
- Dashboard financial/occupancy summaries (`DashboardFinancialSummary`, `DashboardOccupancyBreakdown`, `DashboardRevenueBreakdown`)
- Platform usage billing (`snapshot-vehicle-counts`, `count_tenant_vehicles` → exclude placeholders so tenants aren't charged for it)
- Maintenance, Insurance, Road tax, Periodic inspection, Damage report lists
- Fleet calendar Gantt rows
- Sale/sell-signal flows (`evaluate-vehicle-sell-signals`, `VehicleSaleWizardDialog`)
- CSV/Zoho exports & invoicing auto-generation

**Show with badge ("Placeholder"):**
- Fleet page (with a clear pill, sorted last)
- Reservation create/edit vehicle picker — appears at the bottom of the list, always selectable, with a subtle "Placeholder — internal use only" hint
- Reservations list/detail (badge so staff know it's a placeholder)

**Disable on placeholder:**
- Editing key fields (license plate, model, status dates, financial fields) — show a read-only banner "This is your tenant's placeholder vehicle"
- Delete action (placeholder cannot be deleted)
- Public-facing inspections, contracts PDF generation can still run (staff might want a contract printed) — no change needed beyond visibility filters

## Reservation logic
- `is_vehicle_available()` already updated DB-side; also update client-side `isVehicleAvailableForDates()` in `vehicle-status-utils.ts` to short-circuit on placeholder.
- Reservations on placeholder cars:
  - Excluded from analytics revenue (filter by `vehicle.is_placeholder` in analytics queries)
  - Still produce invoices/contracts normally if staff needs them (no special-casing)
  - Status sync trigger should skip placeholders (they don't go to "rented")

## Settings UI
- Add a small "Placeholder Vehicle" card in Settings → General (or Fleet header banner): explains what it is, shows current placeholder, with a "Recreate" button if missing (calls a new `ensure-placeholder-vehicle` edge function or a simple insert RPC).

## Files to touch (high-level)
- New migration + backfill SQL
- `supabase/functions/register-tenant/index.ts` — create placeholder on signup
- `src/hooks/use-vehicles.ts` — expose `is_placeholder`, optional `excludePlaceholder` flag
- `src/hooks/use-public-data.ts`, `use-car-models.ts` — always exclude
- `src/hooks/use-analytics.ts`, `use-mileage-analytics.ts`, `use-geography-analytics.ts` — exclude in queries
- `src/lib/vehicle-status-utils.ts` — short-circuit availability
- `src/components/fleet/*` — placeholder badge, lock edits, sort last
- `src/components/reservations/*` vehicle pickers — keep visible with hint
- `src/components/dashboard/*`, `src/components/analytics/*` — exclude
- `src/components/booking/*`, `src/pages/public/*` — exclude
- `supabase/functions/snapshot-vehicle-counts/*` + `count_tenant_vehicles` — exclude from billing count
- New `mem://features/fleet-management/placeholder-vehicle` memory entry

## Edge cases
- Existing tenants get a placeholder via backfill (one-time on migration).
- If tenant deletes their placeholder via DB, settings UI offers "Recreate".
- Status sync trigger and sell-signal evaluator: skip placeholders.
- Platform billing: placeholder must not bump vehicle count → free for the tenant.

## Out of scope
- Multiple placeholders per tenant
- Showing placeholder publicly
- Charging customers for placeholder reservations (staff can manually invoice if they want)
