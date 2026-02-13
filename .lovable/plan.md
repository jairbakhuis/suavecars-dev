

# Fix: Check-in / Check-out Emails Not Sending

## Root Cause

The `send-inspection-email` edge function is failing with:
**"Not authorized to send emails from gdcarrental.com"**

On line 1129 of `supabase/functions/send-inspection-email/index.ts`, the "from" address is hardcoded to `noreply@gdcarrental.com`, which is not a verified sender domain in Resend. The verified domain is `suavecars.com`.

## Fix

**File: `supabase/functions/send-inspection-email/index.ts` (line 1129)**

Change:
```
from: `${emailSenderName} <noreply@gdcarrental.com>`,
```
To:
```
from: `${emailSenderName} <noreply@suavecars.com>`,
```

That single line change will fix both pickup and return inspection emails.

## Verification

After the fix, I will re-deploy the edge function and send a test pickup email to `jair@bakhuismc.com` so you can verify it arrives with the correct PDF attachment.

