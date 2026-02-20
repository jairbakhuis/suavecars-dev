

# Redesign the Embeddable Booking Widget

## Problem Summary
The current embed widget has several issues:
- Date pickers allow selecting past dates (no `min` attribute set)
- Missing driver license image upload capability
- Missing Terms and Conditions checkbox
- Design feels rough and not polished enough
- Two separate widget codepaths (standalone HTML page + embed script) with inconsistent features

## Approach: Single, Polished Widget

Rather than maintaining two separate widget implementations, consolidate into one high-quality embed script that covers all use cases. The widget will be completely redesigned with modern, clean styling inspired by the main app's checkout flow.

## Changes

### 1. Fix Date Picker Restrictions (Both Widgets)
- Set `min` attribute to today's date on all pickup/return date inputs
- Set `min` on license expiry date to today
- Set `max` on date of birth to today (must be in the past)
- Ensure return date is always >= pickup date

### 2. Add Missing Fields to Embed Widget
- Add driver license image upload with preview and remove button
- The image will be uploaded via a new `upload_license_image` API action that accepts base64 data
- Add Terms and Conditions checkbox with validation before booking can proceed

### 3. Redesign Embed Widget Styling
- Modern card-based layout with subtle shadows and rounded corners
- Better typography hierarchy and spacing
- Polished form inputs with focus states and proper labels
- Step indicator redesigned with labels (not just dots)
- Vehicle cards with better image presentation
- Mobile-responsive improvements
- Use tenant's primary color throughout (already partially done)
- Smooth transitions between steps

### 4. Backend: License Image Upload Endpoint
- Add a new `upload_license_image` action to the booking-api edge function
- Accepts base64-encoded image data + client_id
- Uploads to the existing `driver-license-images` storage bucket
- Updates the client record with the image URL

### 5. Standalone HTML Widget Sync
- Apply the same date restrictions and terms checkbox to the standalone `get_booking_widget` HTML page
- Ensure feature parity between both widget types

## Technical Details

All changes are in a single file: `supabase/functions/booking-api/index.ts`

### Embed Script (`renderBookingWidget`) Changes:
- Step 1 (Dates): Add `min="${today}"` to date inputs, auto-update return date min when pickup changes
- Step 3 (Details): Add license image upload section with FileReader preview, add terms checkbox
- Step 3 validation: Require terms accepted, validate license expiry is in future, DOB is in past
- Booking flow: After `create_booking` succeeds, if a license image was selected, upload it via the new endpoint
- CSS: Complete overhaul with modern design tokens

### Standalone HTML Widget Changes:
- `initDates()`: Already sets `min` -- verify it works correctly
- Add terms checkbox (already exists but verify validation)
- Add license image upload (currently missing from standalone too)

### New API Action: `upload_license_image`
- Accepts: `tenant_slug`, `client_id`, `image_data` (base64), `file_name`
- Uploads to `driver-license-images` bucket
- Updates `clients.driver_license_image_url`
- Returns the public URL

