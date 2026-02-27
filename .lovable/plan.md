
Implementation steps
1. Update backend email payloads to use `reply_to` (not `replyTo`) in:
   - `supabase/functions/send-reservation-email/index.ts` (custom email + rental documents email)
   - `supabase/functions/send-inspection-email/index.ts`
   - `supabase/functions/manage-reservation/index.ts`
2. Keep using the existing tenant setting `email_reply_to`, but trim/normalize it before assignment and only set `reply_to` when it is non-empty.
3. Add concise debug logs in those functions to confirm which reply address is being applied at send time.
4. Run a codebase check for `resend.emails.send(` to ensure no remaining `replyTo` usage in backend functions.

Technical details
- Root cause: the Resend SDK version used in these backend functions expects `reply_to` (snake_case). `replyTo` is ignored, so Outlook falls back to the `from` address (`noreply@...`).
- No database, auth, or policy changes are required.

Validation
1. Send a reservation confirmation email and verify raw headers include `Reply-To: jair.bakhuis@outlook.com`.
2. Click Reply in Outlook and confirm recipient auto-fills to the configured Reply-To address.
3. Repeat for inspection email and reservation modify/cancel email to confirm consistency.
