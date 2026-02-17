

## Summary

Show the driver's license image, expiry date, and date of birth in the client details dialog (both view and edit modes). The data already exists in the database -- it just needs to be surfaced in the UI.

## What Changes

### 1. Client Details Dialog - View Mode

In the existing driver license card section, add:
- Display the uploaded license image (from `driver_license_image_url`) as a clickable thumbnail that opens full-size
- Show the license expiry date (`driver_license_expiry`)
- Show date of birth (`date_of_birth`)
- Always show the license section (not just when license number exists), so users can see what's missing

### 2. Client Details Dialog - Edit Mode

Add editable fields for:
- Driver license expiry date (date input)
- Date of birth (date input)
- Driver license image upload (file input that uploads to the existing `driver-license-images` storage bucket)

### 3. Edit State

Update the `editData` state and `handleStartEdit` to include `driver_license_expiry` and `date_of_birth`.

### 4. Client Interface

The `Client` interface in `use-clients.ts` already includes `driver_license_expiry`, `date_of_birth`, and `driver_license_image_url` -- no changes needed there.

### 5. Reservation Details

In the reservation detail views, the client info already links to the client record. No separate license storage on reservations is needed -- the client card is the single source of truth.

## Technical Details

### Files to modify

- `src/components/clients/ClientDetailsDialog.tsx`
  - Add `driver_license_expiry` and `date_of_birth` to `editData` state
  - Add date inputs in edit mode for both fields
  - Add file upload input for license image (uploads to `driver-license-images` bucket)
  - In view mode, show license image as thumbnail, expiry date, and date of birth
  - Import `supabase` client for storage upload

### Storage

The `driver-license-images` bucket already exists (private bucket). Image upload will use the standard Supabase storage API to upload, then save the public/signed URL to `clients.driver_license_image_url` via `useUpdateClient`.

### No database changes needed

All required columns (`driver_license_image_url`, `driver_license_expiry`, `date_of_birth`) already exist on the `clients` table.

