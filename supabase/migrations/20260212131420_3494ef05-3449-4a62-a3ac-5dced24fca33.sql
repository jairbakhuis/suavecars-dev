
-- Allow super admins to delete tenants
CREATE POLICY "Super admins can delete tenants"
ON public.tenants
FOR DELETE
USING (is_super_admin(auth.uid()));

-- Allow super admins to insert tenants  
CREATE POLICY "Super admins can insert tenants"
ON public.tenants
FOR INSERT
WITH CHECK (is_super_admin(auth.uid()));

-- Create a function to count vehicles per tenant
CREATE OR REPLACE FUNCTION public.count_tenant_vehicles(_tenant_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::integer FROM public.vehicles WHERE tenant_id = _tenant_id;
$$;
