
-- Fix RLS policy that references auth.users directly (causes permission denied)
DROP POLICY IF EXISTS "Users can check own email authorization" ON public.authorized_admin_emails;
CREATE POLICY "Users can check own email authorization"
ON public.authorized_admin_emails
FOR SELECT
TO authenticated
USING (lower(email) = lower(auth.email()));
