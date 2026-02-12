
# Full Translation Coverage Plan

## Problem
Currently only a few pages (Dashboard, Settings, Invoices, Home) use the translation system. The rest of the admin backend and the public-facing website have hardcoded English text.

## Scope

### 1. Public Website Pages (customer-facing)
These pages have extensive hardcoded English that needs translating:
- **Vehicles.tsx** - "Available Vehicles", "Our Fleet", "Choose Your Perfect Ride", "Explore Our Fleet", "per day", "View Details", "Filters", "vehicles available", etc.
- **VehicleDetails.tsx** - "Vehicle Not Found", "Browse All Vehicles", "Seats", "Transmission", "Fuel", "Features & Amenities", "Select Your Dates", "Pickup Time", "Return Time", "Starting from", "/day", "Checking availability...", "Available for your dates!", "Select Dates to Book", "Continue to Checkout", "Free cancellation up to 24h before pickup", "Back", etc.
- **Checkout.tsx** - "Add-Ons", "Your Details", "Review", "Add-Ons & Extras", "Booking Summary", "Invalid Booking", "Vehicle Not Available", "Continue", "Back", "Confirm Booking", step titles, etc.
- **Confirmation.tsx** - Booking confirmation messages
- **ManageReservation.tsx** - Reservation management text
- **Terms.tsx** - Terms and conditions
- **BookingSearchForm.tsx** - "Pickup Date", "Return Date", "Location", "Search"
- **CustomerForm.tsx** - "First Name", "Last Name", form labels and validation messages
- **ExtrasSelector.tsx** - Extras-related labels
- **PriceSummary.tsx** - Price breakdown labels
- **BookingSteps.tsx** - Step labels

### 2. Admin Backend Pages
These pages need translation support added:
- **Reservations.tsx** - Page uses translation keys but many sub-components don't
- **Fleet.tsx** - Vehicle management text
- **Clients.tsx** - Client management text
- **Contracts.tsx** - Contract management text
- **DamageReports.tsx** - Damage report text
- Various dialog components (ReservationDetailsDialog, VehicleDetailsDialog, ClientDetailsDialog, etc.)

### 3. Translation Files
Both `en.json` and `nl.json` need new keys for:
- `public.vehicles.*` - Vehicle listing page
- `public.vehicleDetails.*` - Vehicle detail page
- `public.checkout.*` - Checkout flow
- `public.confirmation.*` - Confirmation page
- `public.manage.*` - Manage reservation page
- `public.terms.*` - Terms page
- `booking.*` - Booking form components (search form, customer form, extras, price summary)

## Technical Approach

### Step 1: Expand translation JSON files
Add all missing translation keys to both `en.json` and `nl.json` covering every hardcoded string across the app.

### Step 2: Update public-facing pages
Add `useTranslation` hook and replace all hardcoded strings with `t()` calls in:
- `Vehicles.tsx`
- `VehicleDetails.tsx`
- `Checkout.tsx`
- `Confirmation.tsx`
- `ManageReservation.tsx`
- `Terms.tsx`

### Step 3: Update shared booking components
Add translations to:
- `BookingSearchForm.tsx`
- `CustomerForm.tsx`
- `ExtrasSelector.tsx`
- `PriceSummary.tsx`
- `BookingSteps.tsx`
- `VehicleFilters.tsx`

### Step 4: Update admin backend pages
Add translations to pages/components that are still using hardcoded text:
- `Fleet.tsx` and fleet sub-components
- `Clients.tsx` and client sub-components
- `Contracts.tsx`
- `DamageReports.tsx`
- `Reservations.tsx` sub-components
- Various dialog components

### Step 5: Default features translation
The `defaultFeatures` array in `Home.tsx` has hardcoded English. These need to use `t()` calls so they translate when the language changes.

## Estimated Changes
- ~2 large JSON file updates (en.json and nl.json with 150+ new keys each)
- ~20+ component/page file updates to add `useTranslation` and replace hardcoded strings
