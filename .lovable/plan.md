

# No-show & Cancellation Predictor

## Overview
Add inline risk scoring to existing reservation views. Risk is computed client-side from existing booking data. A new `risk_flag_dismissals` table tracks when tenants manually dismiss flags. A new `modification_count` column on `reservations` tracks how many times a booking was edited.

## Database Changes (2 migrations)

**Migration 1 — Add `modification_count` to reservations:**
```sql
ALTER TABLE public.reservations ADD COLUMN modification_count integer NOT NULL DEFAULT 0;
```

**Migration 2 — Create `risk_flag_dismissals` table:**
```sql
CREATE TABLE public.risk_flag_dismissals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL,
  tenant_id uuid NOT NULL,
  dismissed_by uuid NOT NULL,
  dismissed_at timestamptz NOT NULL DEFAULT now(),
  risk_level text NOT NULL,
  reasons text[] NOT NULL DEFAULT '{}'
);
ALTER TABLE public.risk_flag_dismissals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tenant staff can manage dismissals"
  ON public.risk_flag_dismissals FOR ALL TO authenticated
  USING (is_tenant_staff(auth.uid(), tenant_id))
  WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));
CREATE INDEX idx_risk_dismissals_reservation ON public.risk_flag_dismissals(reservation_id);
```

## New Files

### `src/hooks/use-risk-score.ts`
Core risk calculation hook. Takes reservations array + dismissals data, returns a map of `reservation_id → { level, reasons[], dismissed }`.

**Logic (all client-side, per-tenant scoped):**
1. Group all reservations by `client_id`
2. For each active/upcoming reservation, check:
   - **High**: client has any prior reservation that went to "cancelled" after `start_date` passed (no-show), OR client has ≥2 prior cancellations
   - **Medium**: `modification_count > 2`
   - **Low**: booking `created_at` is <24h before `start_date`
3. Highest level wins. Clean bookings = no entry.
4. If `risk_flag_dismissals` contains a row for this reservation matching current reasons, mark as dismissed (hidden).

Also exports `useRiskDismissals()` for fetching/creating dismissal records, and `useIncrementModificationCount()` mutation.

### `src/components/reservations/RiskBadge.tsx`
Small dot badge component. Props: `level`, `reasons[]`, `reservationId`, `onDismiss`.
- Colored dot: green (Low), orange (Medium), red (High)
- Wrapped in `Tooltip` showing human-readable reasons
- Small `×` button triggers dismiss confirmation via `AlertDialog`

## Modified Files

### `src/hooks/use-reservations.ts`
- Add `modification_count` to the `Reservation` interface

### `src/components/reservations/details/ReservationDetailsTab.tsx`
- On save (handleSave), increment `modification_count` via update mutation
- At top of view mode, render `RiskBadge` prominently with reasons list below it
- For Medium/High risk: show "Message on WhatsApp" button using existing `openWhatsApp` utility with the specified pre-filled message template

### `src/components/dashboard/DashboardReservations.tsx`
- Import `useRiskScore` hook
- Add `RiskBadge` dot to upcoming and today's columns
- Sort upcoming: High risk bookings float to top regardless of date

### `src/pages/Reservations.tsx`
- Add `RiskBadge` dot column to the reservations table (before or after status column)

### `src/i18n/locales/en.json` & `nl.json`
- Add translations for risk labels, tooltip text, dismiss confirmation message

## Visual Behavior
- Clean bookings: no badge shown
- Badge is a small colored dot inline in table rows
- Tooltip on hover with concise reasons (e.g. "Previous no-show on 14 Jan" or "Last-minute booking — rental starts in 4 hours")
- Dismiss: `×` icon → confirmation dialog → creates dismissal record → badge disappears
- Dismissal is permanent unless new risk signals appear (checked by comparing current reasons hash vs dismissed reasons)

## WhatsApp Integration
Reuse existing `openWhatsApp()` from `src/lib/whatsapp-utils.ts`. On booking detail page for Medium/High risk, render a button that calls:
```ts
openWhatsApp(client.phone, `Hi ${client.first_name}, just checking in about your rental on ${format(startDate, "MMM d")}. Let us know if everything is still on track! – ${businessName}`)
```
`businessName` comes from the existing `useBusinessSettings` hook (`company_name` key).

