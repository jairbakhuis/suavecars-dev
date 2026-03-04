

## Plan: Email Delivery Checker (Cron Job)

### What it does
Every 2 hours, scan for reservations created in the last 24 hours that are missing a confirmation email send log. Auto-retry sending the email. If retry fails, log the failure for admin visibility.

### Implementation

**1. Create `email_send_logs` table (migration)**
Track every confirmation email sent per reservation to know which ones are missing.

```sql
CREATE TABLE public.email_send_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL,
  tenant_id uuid,
  email_type text NOT NULL DEFAULT 'confirmation',
  sent_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'sent',
  error_message text,
  retry_count integer DEFAULT 0
);
ALTER TABLE public.email_send_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage email logs" ON public.email_send_logs FOR ALL
  USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'super_admin'))
  WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'super_admin'));
CREATE INDEX idx_email_logs_reservation ON public.email_send_logs(reservation_id);
```

**2. Create Edge Function `check-email-delivery/index.ts`**
- Query reservations created in last 24h with status `confirmed` or `pending`
- LEFT JOIN against `email_send_logs` to find those without a `confirmation` log
- For each missing one: invoke `send-reservation-email` function
- On success: insert a log row with status `sent`
- On failure: insert a log row with status `failed` and error message
- Cap retries at 3 per reservation to avoid infinite loops

**3. Log successful sends from existing flows**
- Edit `send-reservation-email/index.ts`: after successful Resend send, insert into `email_send_logs`
- Edit `booking-api/index.ts` (`handleCreateBooking`): same — log after calling send-reservation-email
- Edit frontend confirmation step and checkout: the edge function handles logging, so no frontend changes needed

**4. Set up cron job (SQL insert, not migration)**
```sql
SELECT cron.schedule(
  'check-email-delivery-every-2h',
  '0 */2 * * *',
  $$ SELECT net.http_post(
    url:='https://lppyxeoskelndowurxay.supabase.co/functions/v1/check-email-delivery',
    headers:='{"Content-Type":"application/json","Authorization":"Bearer <anon_key>"}'::jsonb,
    body:='{}'::jsonb
  ) AS request_id; $$
);
```

**5. Config**
- Add `verify_jwt = false` for `check-email-delivery` in `supabase/config.toml`

### Files to create/edit
1. **Migration** — create `email_send_logs` table
2. **Create** `supabase/functions/check-email-delivery/index.ts`
3. **Edit** `supabase/functions/send-reservation-email/index.ts` — insert log on success
4. **Edit** `supabase/config.toml` — add function config
5. **SQL insert** — schedule cron job

### Summary
- Runs every 2 hours
- Catches any reservation missing a confirmation email within 24h
- Auto-retries up to 3 times
- Logs all attempts for audit trail
- No admin notification noise for transient failures

