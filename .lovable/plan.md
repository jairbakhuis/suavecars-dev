

## Add Documents Panel to Reservation Detail Page

### Database Migration

Create `document_events` table. Both `sent_at` and `sent_to_email` are nullable — a row is inserted for every generation event, not just sends.

```sql
CREATE TABLE public.document_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL,
  tenant_id uuid NOT NULL,
  document_type text NOT NULL,
  generated_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  sent_to_email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.document_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant staff can manage document events"
  ON public.document_events FOR ALL TO authenticated
  USING (is_tenant_staff(auth.uid(), tenant_id))
  WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

CREATE POLICY "Public can view demo tenant document events"
  ON public.document_events FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001'::uuid);

CREATE INDEX idx_document_events_reservation ON public.document_events (reservation_id);
CREATE INDEX idx_document_events_tenant ON public.document_events (tenant_id);
```

---

### New Files

**`src/hooks/use-document-events.ts`**
- `useDocumentEvents(reservationId)` — fetches all events, returns latest per `document_type`
- `useInsertDocumentEvent()` — mutation with 60-second dedup guard (same reservation + document_type within 60s = skip)
- Event insert always works with `sent_at` and `sent_to_email` as optional/nullable

**`src/components/reservations/details/DocumentsPanel.tsx`**
- Card listing document types that have at least one event
- Label logic derived strictly from `sent_at`:
  - `sent_at` populated + `sent_to_email` populated → "Sent [date] to [email]"
  - `sent_at` null + `document_type = 'signed_contract'` → "Uploaded [date]"
  - `sent_at` null → "Generated [date]" (for checkin/checkout docs) or "Downloaded [date]" (for admin downloads)
- Each row has [View] and [Resend] (no Resend for signed_contract)
- View: regenerates on-demand via existing generators; signed_contract opens URL directly
- Resend: confirmation dialog with editable email, calls `send-reservation-email`, inserts new event with `sent_at = now()`

---

### Placement — Outside Tabs, Not Inside ContractTab

The DocumentsPanel will be placed **below the Tabs component** in `ReservationDetailsDialog.tsx`, so it is always visible regardless of which tab is active. This ensures tenants see it immediately without navigating to the Contract tab.

```text
┌─────────────────────────────────────────┐
│ Reservation RES-XXXXX        [status]   │
├─────────────────────────────────────────┤
│ [Details] [Client] [Contract] [Comms]   │
│                                         │
│   ... tab content ...                   │
│                                         │
├─────────────────────────────────────────┤
│ 📄 Documents                            │
│  Contract     Sent Mar 23 to j@e.com    │
│  Invoice      Downloaded Mar 23         │
│  Pickup Doc   Generated Mar 25          │
│  ...                                    │
└─────────────────────────────────────────┘
```

---

### Event Tracking — Where Inserts Happen

All inserts use nullable `sent_at` / `sent_to_email`:

| Flow | `sent_at` | `sent_to_email` | Label |
|------|-----------|-----------------|-------|
| Admin clicks Download button | null | null | "Downloaded [date]" |
| Checkin/checkout generates doc | null | null | "Generated [date]" |
| Email sent via edge function | now() | recipient | "Sent [date] to [email]" |
| Signed contract uploaded | null | null | "Uploaded [date]" |

**Modified files for tracking inserts:**
- `supabase/functions/send-reservation-email/index.ts` — append insert after successful email send, with `sent_at = now()` and `sent_to_email`
- `src/lib/document-api.ts` — after `downloadDocument`, insert event with `sent_at = null`
- `src/components/contracts/SignedDocumentUpload.tsx` — after upload, insert `signed_contract` event
- `src/components/reservations/details/ContractTab.tsx` — after download/send actions, insert events

---

### Files Summary

| File | Action |
|------|--------|
| New migration | Create `document_events` table |
| `src/hooks/use-document-events.ts` | New hook |
| `src/components/reservations/details/DocumentsPanel.tsx` | New component |
| `src/components/reservations/ReservationDetailsDialog.tsx` | Add DocumentsPanel below Tabs |
| `supabase/functions/send-reservation-email/index.ts` | Append event insert after email send |
| `src/lib/document-api.ts` | Append event insert after download |
| `src/components/contracts/SignedDocumentUpload.tsx` | Append event insert after upload |
| `src/components/reservations/details/ContractTab.tsx` | Append event inserts after download/send actions |

### What Does Not Change
- No existing document generation logic
- No existing buttons removed or moved
- No PDFs stored in storage
- No changes to invoice/contract/payment logic

