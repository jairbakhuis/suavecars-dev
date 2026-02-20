

# Add Hero Date Picker and Filtered Vehicle Explorer Widgets

## What exists today

The embed system currently offers two widgets:
- **Vehicle Showcase** (`data-widget="vehicles"`): A simple grid of all vehicle cards -- no date filtering, no category/transmission/fuel filters
- **Full Booking** (`data-widget="booking"`): A complete multi-step flow starting with date selection

## What's missing

1. **Hero Date Picker Widget** -- A standalone search bar (like your main site's hero) where visitors pick dates, times, and location, then click "Search" to filter vehicles. This is the most common element rental sites embed in their hero section.

2. **Vehicle Filters** -- The current vehicle showcase just dumps all cars. No way to filter by category, transmission, fuel type, or price range like your main Vehicles page.

3. **Widget Communication** -- If a tenant has a hero widget AND a vehicles widget on the same page, selecting dates in the hero should automatically filter the vehicles below to show only available cars.

## Plan

### 1. New widget type: `data-widget="hero"`

A sleek, responsive date picker bar matching the main app's `BookingSearchForm`:
- Pickup date + time
- Return date + time  
- Pickup location dropdown (fetched from API)
- "Search Cars" button styled with tenant brand color
- Past dates disabled automatically
- Return date auto-constrained to be after pickup date

Embed code:
```text
<div data-suavefleet data-tenant="your-slug" data-widget="hero"></div>
```

### 2. Enhanced vehicle showcase with filters

Add a filter bar to `data-widget="vehicles"` that includes:
- Category filter (checkboxes or pills)
- Transmission filter (automatic / manual)
- Fuel type filter
- Price range slider
- A "Clear filters" button
- Filters fetched dynamically from `get_vehicles` response data

### 3. Widget-to-widget communication

When both `hero` and `vehicles` widgets exist on the same page:
- Clicking "Search Cars" in the hero widget dispatches a custom DOM event with dates/location
- The vehicles widget listens for this event and re-fetches with availability filtering
- Vehicles that are unavailable for the selected dates are hidden
- A summary bar appears above vehicles: "Showing available cars for Mar 1 - Mar 5"

If no hero widget exists on the page, the vehicles widget works standalone (shows all cars, no date filter).

### 4. Update API docs page

Add documentation for the new `hero` widget type and the enhanced vehicles widget, including:
- Embed snippets for hero-only, vehicles-only, and combined hero + vehicles
- Explanation of how widgets communicate on the same page

## Technical Details

### Files to modify

**`supabase/functions/booking-api/index.ts`** -- In the `handleGetEmbedScript` function:

1. Add `renderHero(el, slug)` function:
   - Fetches locations via `get_settings` and `get_locations`
   - Renders a horizontal form bar with date inputs (`min` set to today), time selects, location dropdown
   - On submit, dispatches `CustomEvent('suavefleet-search', { detail: { pickup, return, pickupTime, returnTime, location } })` on the container
   - If a vehicles widget exists on the page, it triggers re-fetch with date params

2. Update `renderVehicles(el, slug, bookingUrl)` function:
   - After loading vehicles, extract unique categories, transmissions, fuel types, and price range
   - Render a filter bar above the grid with pill-style toggles
   - Add client-side filtering logic (no extra API calls for category/transmission/fuel)
   - Listen for `suavefleet-search` events to re-fetch with `pickup_date` / `return_date` params for availability filtering
   - Show "Available for [dates]" banner when date-filtered

3. Wire up widget type detection:
   - Add `else if(widget === 'hero') renderHero(el, slug);` to the container loop

**`src/pages/public/ApiDocs.tsx`**:

4. Add a new section documenting the hero widget with embed snippets
5. Update the vehicles widget docs to mention filters and hero integration
6. Add a "Recommended Setup" example showing hero + vehicles together:
   ```text
   <!-- Hero Search Bar -->
   <div data-suavefleet data-tenant="your-slug" data-widget="hero"></div>

   <!-- Vehicle Grid (auto-filters when hero is used) -->
   <div data-suavefleet data-tenant="your-slug" data-widget="vehicles"></div>

   <script src="...?action=get_embed_script&tenant_slug=your-slug"></script>
   ```

### Styling approach

- Hero widget: Horizontal layout on desktop (all fields in one row), stacks vertically on mobile
- Filter bar: Horizontal pills with active state using tenant brand color
- Both inherit the existing font-family and design language from the embed script
- Smooth transitions when filters change (fade in/out vehicle cards)

