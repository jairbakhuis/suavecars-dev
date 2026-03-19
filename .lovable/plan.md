

# Reservation Change Confirmation & Document Sync System

## Summary

Add a post-save confirmation system that shows affected artifacts after reservation modifications, with snapshot-based PDF backup and Zoho re-sync handling.

## What gets built

1. **`document_snapshots` database table** -- stores JSON snapshots of reservation/invoice/extras data at email-send time, enabling old PDF reconstruction for 30 days
2. **Enhanced `showChangesSummary` dialog** -- add an "Affected Documents" section listing recalculated invoices, Zoho sync status, and updated PDFs; add "Email Updated Docs" button
3. **Appended artifacts list in `showDiscountConfirm` dialog** -- show affected documents below existing pricing summary (no logic changes)
4. **Zoho sync reset** -- reset `zoho_sync_status` to `pending` on invoice recalculation
5. **Snapshot capture in edge function** -- upsert snapshot before generating/sending documents
6. **Cleanup cron job** -- scheduled edge function to purge snapshots older than 30 days

## Database Changes

### New table: `document_snapshots`
```sql
CREATE TABLE public.document_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL,
  tenant_id uuid NOT NULL,
  snapshot_data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT document_snapshots_reservation_id_key UNIQUE (reservation_id)
);

ALTER TABLE public.document_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant staff can manage snapshots"
  ON public.document_snapshots FOR ALL
  TO authenticated
  USING (is_tenant_staff(auth.uid(), tenant_id))
  WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

CREATE INDEX idx_document_snapshots_created_at ON public.document_snapshots (created_at);
```

### Cron job (via pg_cron, which is enabled)
```sql
SELECT cron.schedule(
  'cleanup-document-snapshots',
  '0 3 * * *',  -- daily at 3 AM
  $$DELETE FROM public.document_snapshots WHERE created_at < now() - interval '30 days'$$
);
```

## File Changes

### `src/components/reservations/details/ReservationDetailsTab.tsx`

**Changes Summary dialog** (lines 922-975):
- Add an "Affected Documents" section below the changes table showing:
  - "Reservation [number] updated"
  - "Invoice [number] recalculated" (if invoice was synced)
  - "Zoho Books sync queued" (if invoice had `zoho_sync_status = 'synced'`)
  - "PDFs will reflect new totals"
- Keep existing trigger logic, email button, and dismiss handler unchanged

**Discount Confirm dialog** (lines 1642-1703):
- Append an "Affected Documents" list below the existing pricing summary, same items as above
- Do NOT change how it triggers (`handleConfirmDiscountSave`), how it sends emails (`handleSaveDiscount`), or any existing logic

**Zoho sync reset** in `syncInvoiceAfterExtrasChange` (line 394-400) and `handleSave` invoice update:
- Add `zoho_sync_status: 'pending'` to `updateInvoice.mutateAsync` calls when the invoice's current `zoho_sync_status` is `'synced'`
- The `useUpdateInvoice` hook already supports passing `zoho_sync_status` (line 159-160 of use-invoices.ts)

**Compute affected docs** -- add a `useMemo` that derives the affected documents list from `rentalInvoice` state (invoice number, zoho status, etc.) for use in both dialogs.

### `supabase/functions/send-reservation-email/index.ts`

Before generating PDFs (around line 1600, after fetching reservation data):
- Upsert into `document_snapshots` with `reservation_id` as conflict key
- Snapshot includes: reservation fields, client fields, invoice fields, extras, business settings -- everything needed to reconstruct the PDF later
- Uses service role client, so no RLS issues

### No new edge function needed for cleanup
pg_cron is enabled and can run the DELETE directly via SQL schedule -- no edge function required.

## Technical Notes

- The unique constraint on `reservation_id` ensures only one snapshot per reservation exists; each email send overwrites the previous snapshot
- RLS restricts `document_snapshots` to authenticated tenant staff only -- no public access
- The `useUpdateInvoice` hook already strips and re-applies `zoho_sync_status` before the DB call (line 159), so passing it works without modification
- The discount dialog's existing trigger, save, and email logic remain completely untouched -- only UI additions below the pricing summary

