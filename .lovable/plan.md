

## Summary

When a location like "Hotel" or "Airport" is created, the address may not be known upfront -- the customer needs to provide it. This plan makes the location address optional and adds a flag that prompts customers for additional details (like hotel name or specific address) during booking.

## What Changes

### 1. Database Changes

**pickup_locations table**
- Make the `address` column optional (allow NULL)
- Add a new `requires_customer_address` boolean column (default: false) -- when true, the booking form will show an extra text field asking the customer to provide their address/hotel name

**reservations table**
- Add a `pickup_location_details` text column (nullable) to store the customer-provided address, hotel name, or any specifics for the chosen location

### 2. Settings -- Location Management

In the location creation/edit dialog (`LocationsSettingsTab.tsx`):
- Make the address field no longer required (remove the asterisk, allow empty)
- Add a toggle/checkbox: "Ask customer for address details" -- this maps to `requires_customer_address`
- When enabled, show a small hint explaining that customers will see an additional text field during booking

### 3. Public Booking Flow (Checkout)

In the checkout page (`Checkout.tsx`):
- After the customer selects a pickup location, if that location has `requires_customer_address = true`, show an additional text input field labeled something like "Enter your hotel name or address"
- Save the entered value to `reservations.pickup_location_details` when creating the reservation

### 4. Admin Reservation Wizard

In the admin reservation creation wizard (`ReservationDetailsStep.tsx`):
- Same behavior: when a location with `requires_customer_address` is selected as pickup or return location, show an additional text input for details
- Save to `reservations.pickup_location_details`

### 5. Booking Search Form

In the search form (`BookingSearchForm.tsx`):
- If the selected location requires customer address, show the additional field right there so it flows through to checkout

### 6. Wizard State Types

Update `WizardState` in `types.ts` to include `pickup_location_details: string`

### 7. Reservation Details Display

In reservation detail views (`ReservationDetailsTab.tsx`, `ClientInfoTab.tsx`), display the `pickup_location_details` value when present so admins can see what the customer entered.

## Technical Details

### Database migration SQL

```sql
-- Make address optional
ALTER TABLE public.pickup_locations ALTER COLUMN address DROP NOT NULL;

-- Add flag for requiring customer address
ALTER TABLE public.pickup_locations 
  ADD COLUMN requires_customer_address boolean DEFAULT false;

-- Add customer-provided location details to reservations
ALTER TABLE public.reservations 
  ADD COLUMN pickup_location_details text;
```

### Files to modify
- `supabase/migrations/` -- new migration file
- `src/components/settings/LocationsSettingsTab.tsx` -- remove address requirement, add toggle
- `src/hooks/use-locations.ts` -- update PickupLocation interface
- `src/components/reservations/wizard/types.ts` -- add pickup_location_details to WizardState
- `src/components/reservations/wizard/ReservationDetailsStep.tsx` -- conditional text input
- `src/components/booking/BookingSearchForm.tsx` -- conditional text input
- `src/pages/public/Checkout.tsx` -- conditional text input, save to reservation
- `src/components/booking/CustomerForm.tsx` -- possibly pass location context
- `src/components/reservations/details/ReservationDetailsTab.tsx` -- display location details
- `src/integrations/supabase/types.ts` -- auto-updated after migration

