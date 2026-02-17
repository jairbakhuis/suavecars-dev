-- Allow anonymous users to read basic tenant info (needed for custom domain resolution and public site)
CREATE POLICY "Anyone can view public tenant info"
ON public.tenants
FOR SELECT
USING (true);

-- Drop the more restrictive policies that are now redundant for SELECT
DROP POLICY IF EXISTS "Super admins can view all tenants" ON public.tenants;
DROP POLICY IF EXISTS "Users can view tenants they belong to" ON public.tenants;