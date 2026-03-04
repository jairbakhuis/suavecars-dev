

## Plan: Add Biller (Company) to Reservations

### Overview
Add the ability to specify a separate "biller" (company) for a reservation, so invoices are addressed and emailed to the billing company instead of (or in addition to) the driver/client. This affects the database, public checkout, admin reservation wizard, reservation details, invoice PDFs, and all email flows.

### 1. Database Migration — Add biller fields to `reservations` table

Add 4 nullable columns to `reservations`:
```sql
ALTER TABLE public.reservations 
  ADD COLUMN biller_name text,
  ADD COLUMN biller_email text,
  ADD COLUMN biller_address text,
  ADD COLUMN has_separate_biller boolean NOT NULL DEFAULT false;
```

No new tables needed. The biller info lives on the reservation since it's per-booking.

### 2. Public Checkout (`src/pages/public/Checkout.tsx`)

In the Customer Details step (Step 2), after the existing customer form fields:
- Add a toggle/switch labeled **"Biller"** with default state "Same as driver"
- When toggled OFF (separate biller), show 3 new fields: Biller Name, Biller Email, Biller Address
- Store these in local state and include them in the reservation insert

Also update `src/components/booking/CustomerForm.tsx` to include the biller toggle and fields, since that's the shared form component used in checkout.

### 3. Admin Reservation Wizard

Update `src/components/reservations/wizard/types.ts`:
- Add `has_separate_biller`, `biller_name`, `biller_email`, `biller_address` to `WizardState`

Update `src/components/reservations/wizard/ReservationDetailsStep.tsx`:
- Add the same biller toggle and fields in the admin wizard form

Update `src/components/reservations/ReservationWizard.tsx`:
- Include biller fields in the reservation creation payload

### 4. Reservation Details Tab

Update `src/components/reservations/details/ReservationDetailsTab.tsx`:
- Display biller info in view mode (if `has_separate_biller` is true)
- Allow editing biller fields in edit mode with the same toggle pattern

### 5. Invoice PDF Generation (`src/lib/invoice-pdf-generator.ts`)

When a reservation has a separate biller:
- Show the biller name, email, and address as the "Bill To" on the invoice instead of (or alongside) the client/driver info
- The driver info remains visible as "Renter" but the billing section shows the company

### 6. Email Communication Rules

**`send-reservation-email` edge function:**
- On reservation confirmation (with invoice + contract): send to BOTH client email AND biller email (if separate biller exists)

**`send-inspection-email` edge function:**
- Pickup inspection: send to client ONLY (no biller)
- Return inspection: send to client ONLY (no biller)

**Settlement/fuel/damage invoices** (generated during return flow in `VehiclePickupReturn.tsx`):
- When sending settlement or post-return invoice emails: send to BOTH client and biller

To implement this, the edge functions need to:
1. Check `reservation.has_separate_biller` and `reservation.biller_email`
2. Send to additional recipient when applicable

### 7. Reservation Details Dialog — Client Info Tab

Update `src/components/reservations/details/ClientInfoTab.tsx` to show biller info if present.

### 8. Update Changelog

Add entry for this feature in `src/lib/changelog.ts`.

### Files to modify
1. **Database migration** — add 4 columns to reservations
2. `src/components/reservations/wizard/types.ts` — add biller fields to WizardState
3. `src/components/reservations/wizard/ReservationDetailsStep.tsx` — biller toggle + fields
4. `src/components/reservations/ReservationWizard.tsx` — include biller in creation
5. `src/pages/public/Checkout.tsx` — biller toggle + fields in customer step
6. `src/components/booking/CustomerForm.tsx` — biller section in shared form
7. `src/components/reservations/details/ReservationDetailsTab.tsx` — view/edit biller
8. `src/hooks/use-reservations.ts` — add biller fields to Reservation type
9. `src/lib/invoice-pdf-generator.ts` — bill-to section uses biller when present
10. `supabase/functions/send-reservation-email/index.ts` — CC biller on confirmation + invoice emails
11. `supabase/functions/send-inspection-email/index.ts` — CC biller on return settlement only
12. `supabase/functions/booking-api/index.ts` — handle biller fields in API bookings
13. `src/lib/changelog.ts` — release notes

