

## Plan: Client Uniqueness & Email Optionality Overhaul

### What changes

**Database migration:**
1. Backfill existing clients with no DOB: `UPDATE public.clients SET date_of_birth = '1990-01-01' WHERE date_of_birth IS NULL`
2. Drop the old unique index: `DROP INDEX IF EXISTS clients_email_tenant_unique`
3. Create new unique index: `CREATE UNIQUE INDEX clients_name_dob_tenant_unique ON public.clients (lower(first_name), lower(last_name), date_of_birth, tenant_id) WHERE date_of_birth IS NOT NULL AND tenant_id IS NOT NULL`
4. Update `lookup_client_id` function to match on `(first_name, last_name, date_of_birth, tenant_id)` instead of email

**Clients page (`src/pages/Clients.tsx`):**
- Add `date_of_birth` as required field (with `*`), remove `*` from license number and license expiry
- Validation: require `first_name`, `last_name`, `phone`, `date_of_birth`

**Client edit dialog (`src/components/clients/ClientDetailsDialog.tsx`):**
- Add DOB to required validation in `handleSave` — error if missing
- Remove any implicit email requirement; keep email optional
- Update duplicate error message to mention name+DOB instead of email

**Reservation wizard new client form (`src/components/reservations/wizard/ReservationDetailsStep.tsx`):**
- Add `date_of_birth` field to `newClientForm` state and the inline form UI
- Require DOB in `handleCreateClient` validation
- Pass `date_of_birth` to `createClient.mutateAsync`

**Public booking form (`src/components/booking/CustomerForm.tsx`):**
- Make `dateOfBirth` always required (not just when minimum age is set)
- Keep email required for public bookings (needed for confirmation emails)

**Client info tab (`src/components/reservations/details/ClientInfoTab.tsx`):**
- Add DOB as required when saving edits

**Email guard (`src/components/reservations/VehiclePickupReturn.tsx`):**
- Skip `send-inspection-email` call when `reservation.clients?.email` is falsy
- Update success toast to not mention email when no email exists

### Files to modify
1. New SQL migration (backfill + drop old index + create new index + update lookup function)
2. `src/pages/Clients.tsx`
3. `src/components/clients/ClientDetailsDialog.tsx`
4. `src/components/reservations/wizard/ReservationDetailsStep.tsx`
5. `src/components/booking/CustomerForm.tsx`
6. `src/components/reservations/details/ClientInfoTab.tsx`
7. `src/components/reservations/VehiclePickupReturn.tsx`

