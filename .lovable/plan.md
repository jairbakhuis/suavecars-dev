

## Plan: Communication Reminders (Email Only + Manual Send)

### Overview
Add a "Communication" settings tab where tenants configure automated email reminders (before pickup / before dropoff). Also add a "Send Reminder" action in the client details dialog so tenants can manually trigger any configured reminder for a specific reservation.

### Database

**New table: `communication_reminders`**

| Column | Type | Default |
|--------|------|---------|
| id | uuid PK | gen_random_uuid() |
| tenant_id | uuid NOT NULL | |
| name | text NOT NULL | |
| reminder_type | text NOT NULL | `before_pickup` or `before_dropoff` |
| time_value | integer NOT NULL | e.g. 24 |
| time_unit | text NOT NULL | `hours` or `days` |
| is_active | boolean | true |
| email_subject | text NOT NULL | |
| email_body | text NOT NULL | |
| created_at / updated_at | timestamptz | now() |

RLS: admin/super_admin can manage. No public access.

**New table: `reminder_logs`** (dedup for automated sends)

| Column | Type |
|--------|------|
| id | uuid PK |
| reminder_id | uuid NOT NULL |
| reservation_id | uuid NOT NULL |
| sent_at | timestamptz | now() |
| UNIQUE(reminder_id, reservation_id) |

RLS: admin/super_admin only.

Update trigger on `communication_reminders` for `updated_at`.

### Frontend

**1. `CommunicationSettingsTab.tsx`** — new settings tab
- Table listing reminders (name, type badge, timing, active toggle, edit/delete)
- Add/Edit dialog: name, type select, time_value + time_unit, email subject, email body textarea
- Placeholder hints shown below body: `{{client_name}}`, `{{vehicle}}`, `{{start_date}}`, `{{end_date}}`, `{{start_time}}`, `{{end_time}}`, `{{location}}`
- Follows same CRUD pattern as ConfigOptionsTab

**2. `use-communication-reminders.ts`** — standard CRUD hook

**3. `Settings.tsx`** — add "Communication" tab between "Website" and "Maintenance"

**4. Translations** — add keys in en.json and nl.json

**5. `ClientDetailsDialog.tsx`** — add "Send Reminder" button per reservation
- When expanded, show a dropdown/button next to each reservation that lists active reminders
- Clicking one invokes the edge function to send that reminder immediately for that reservation
- Shows toast on success/failure

### Backend

**New edge function: `send-reminder-emails/index.ts`**
- Two modes:
  - **Manual**: receives `{ reminderId, reservationId }` — sends immediately, logs to `reminder_logs`
  - **Cron**: no body — queries all active reminders across tenants, finds matching reservations within the time window, sends unsent ones, logs each
- Fetches reminder template, reservation + client + vehicle data
- Replaces placeholders in subject/body
- Sends via Resend using tenant's sender settings (from `business_settings`)
- `verify_jwt = false` in config.toml (cron needs unauthenticated access; manual calls pass auth header)

**Cron job**: pg_cron + pg_net to invoke every 15 minutes.

### Files to create/modify
1. **DB migration** — `communication_reminders`, `reminder_logs` tables + RLS + trigger
2. **Create** `src/hooks/use-communication-reminders.ts`
3. **Create** `src/components/settings/CommunicationSettingsTab.tsx`
4. **Edit** `src/pages/Settings.tsx` — add tab
5. **Edit** `src/i18n/locales/en.json` + `nl.json`
6. **Edit** `src/components/clients/ClientDetailsDialog.tsx` — add send reminder action per reservation
7. **Create** `supabase/functions/send-reminder-emails/index.ts`
8. **Cron SQL** via insert tool (contains project-specific URL/key)

