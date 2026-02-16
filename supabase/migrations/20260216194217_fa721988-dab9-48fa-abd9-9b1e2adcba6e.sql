
-- Fix 1: Remove the overly permissive "Anon can check email authorization" policy
-- The auto_assign_role_on_signup trigger handles role assignment server-side
DROP POLICY IF EXISTS "Anon can check email authorization" ON public.authorized_admin_emails;

-- Fix 2: Remove the public SELECT on tenants that exposes owner_user_id and subscription data
-- The tenants_public view already provides safe public access
DROP POLICY IF EXISTS "Public can view tenants by slug or domain" ON public.tenants;
