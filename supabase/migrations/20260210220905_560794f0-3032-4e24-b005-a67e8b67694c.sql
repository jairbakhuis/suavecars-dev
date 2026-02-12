
-- Add RLS policies to authorized_admin_emails table
-- RLS is already enabled, just need policies

-- Allow admins to fully manage authorized emails
CREATE POLICY "Admins can manage authorized emails"
ON public.authorized_admin_emails FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin') OR public.is_super_admin(auth.uid()))
WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.is_super_admin(auth.uid()));

-- Allow authenticated users to check if their own email is authorized (for auto-assign on login)
CREATE POLICY "Users can check own email authorization"
ON public.authorized_admin_emails FOR SELECT
TO authenticated
USING (lower(email) = lower((SELECT email FROM auth.users WHERE id = auth.uid())));

-- Allow anon users to check email authorization (for signup validation)
CREATE POLICY "Anon can check email authorization"
ON public.authorized_admin_emails FOR SELECT
TO anon
USING (true);
