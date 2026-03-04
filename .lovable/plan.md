

## Plan: Self-Pickup Location Type with Multiple Addresses

### Concept
Add a new location type "Self Pickup" that tenants can configure. Instead of a single address, self-pickup locations can have multiple addresses. When a customer selects a self-pickup location, they see the address directly (if one) or choose from a dropdown (if multiple).

### Database Change
Add two columns to `pickup_locations`:
- `is_self_pickup` (boolean, default false) — marks a location as self-pickup type
- `self_pickup_addresses` (jsonb, default '[]') — array of address objects: `[{ "label": "Main Office", "address": "123 Street, City" }]`

### Files to modify

**1. Database migration** — add `is_self_pickup` and `self_pickup_addresses` columns to `pickup_locations`

**2. `src/hooks/use-locations.ts`** — add `is_self_pickup` and `self_pickup_addresses` fields to the `PickupLocation` interface

**3. `src/components/settings/LocationsSettingsTab.tsx`** — Admin UI changes:
- Add a "Self Pickup" toggle in the location form
- When enabled, hide the single address field and show a dynamic list where the tenant can add/remove multiple addresses (label + address pairs)
- Show a badge "Self Pickup" in the locations table for self-pickup locations

**4. `src/components/booking/BookingSearchForm.tsx`** — Public booking:
- When a self-pickup location is selected, if it has 1 address: display it as info text
- If it has multiple addresses: show a dropdown for the customer to pick the correct one
- Store the selected self-pickup address in the `locationDetails` URL param (reuse existing field)

**5. `src/pages/public/VehicleDetails.tsx`** — Same self-pickup address selection logic as the search form

**6. `src/components/reservations/wizard/ReservationDetailsStep.tsx`** — Admin wizard:
- When a self-pickup location is chosen, show the address selection (single display or dropdown) instead of the "requires customer address" input

**7. `src/pages/public/Checkout.tsx`** — Display the selected self-pickup address in the booking summary

### How it works for the customer
1. Customer selects a location marked as "Self Pickup" 
2. If the location has **one** address → the address is displayed as read-only info
3. If the location has **multiple** addresses → a dropdown appears for the customer to select one
4. The selected address is stored as `pickup_location_details` on the reservation (reusing the existing field)

### How it works for the tenant
1. Go to Settings → Locations → Add/Edit Location
2. Toggle "Self Pickup" on
3. Add one or more addresses with labels (e.g., "Airport Office — 123 Airport Rd")
4. Operating hours and fees still apply as normal

