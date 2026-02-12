

## Reservation Modification Feature

This feature allows customers to modify or cancel their reservations within a configurable time window, and gives admins full editing capabilities.

### What will be built

**1. Cancellation/Modification Policy Setting**
- Add a new `modification_cutoff_hours` setting (default: 24) in the General Settings tab
- This controls how many hours before pickup a client can still modify/cancel

**2. Public "Manage My Reservation" Page (`/manage-reservation`)**
- A lookup form where clients enter their reservation number + email
- Once verified, they see their reservation details and can:
  - Change dates (with availability re-check)
  - Cancel the reservation
  - See a message if the cutoff has passed ("modifications are no longer allowed")
- Date changes trigger: vehicle availability validation, total recalculation, invoice sync, and a new confirmation email (to both client and admin)

**3. Edit Link in Confirmation Email**
- Add a "Modify or Cancel Reservation" button/link in the email sent by the `send-reservation-email` edge function
- Links to `/manage-reservation?ref=RESERVATION_NUMBER&email=CLIENT_EMAIL`

**4. Admin Reservation Editing (already partially exists)**
- The admin `ReservationDetailsTab` already supports editing dates, vehicle, status, locations, and extras
- This will be verified and enhanced if needed to ensure invoice syncing and email notifications work on admin edits too

### Technical Details

**Database Changes:**
- Add `modification_cutoff_hours` to `business_settings` (value: `"24"`, label: `"Modification Cutoff (Hours)"`)
- Add RLS policy on reservations allowing public UPDATE of `start_date`, `end_date`, `status` (to `cancelled` only) -- actually, we will use an edge function instead to avoid complex RLS

**New Edge Function: `manage-reservation`**
- Accepts: `{ reservation_number, email, action, new_start_date?, new_end_date? }`
- Validates reservation ownership (number + email match)
- Checks modification cutoff window
- For date changes: checks vehicle availability, recalculates total, updates reservation + invoice
- For cancellation: sets status to `cancelled`
- Triggers confirmation email on changes
- Returns updated reservation data

**New Page: `src/pages/public/ManageReservation.tsx`**
- Step 1: Lookup form (reservation number + email)
- Step 2: Show reservation details with modify/cancel options
- Date picker for new dates, availability check, price recalculation preview
- Respects the cutoff policy

**Modified Files:**
- `src/App.tsx` -- add `/manage-reservation` route
- `src/components/settings/GeneralSettingsTab.tsx` -- add modification cutoff hours field
- `supabase/functions/send-reservation-email/index.ts` -- add "Manage Reservation" link in email HTML
- `src/pages/public/Confirmation.tsx` -- add "Manage Reservation" link
- `src/hooks/use-reservations.ts` -- no changes needed (admin hooks already exist)

**New Files:**
- `supabase/functions/manage-reservation/index.ts` -- edge function for secure reservation modifications
- `src/pages/public/ManageReservation.tsx` -- public reservation management page

**Flow Summary:**

```text
Client receives email
  -> Clicks "Manage Reservation"
  -> Lands on /manage-reservation?ref=RES-XXX&email=xxx
  -> Sees reservation details
  -> Can change dates or cancel (if within cutoff)
  -> Edge function validates, updates DB, sends new email
  -> Client sees updated confirmation
```

