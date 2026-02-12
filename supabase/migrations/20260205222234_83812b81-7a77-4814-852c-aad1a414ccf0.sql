-- Update RLS policies for business_settings to allow super_admins full access

-- Drop existing restrictive policies
DROP POLICY IF EXISTS "Tenant members can insert business settings" ON public.business_settings;
DROP POLICY IF EXISTS "Tenant members can update business settings" ON public.business_settings;
DROP POLICY IF EXISTS "Tenant members can delete business settings" ON public.business_settings;

-- Create new policies that allow super_admins OR tenant members

-- Insert policy: super_admin can insert for any tenant, tenant members can insert for their own tenant
CREATE POLICY "Super admins or tenant members can insert business settings" 
ON public.business_settings 
FOR INSERT 
WITH CHECK (
  (tenant_id IS NOT NULL) AND (
    is_super_admin(auth.uid()) OR user_has_tenant_access(tenant_id)
  )
);

-- Update policy: super_admin can update any tenant's settings, tenant members can update their own
CREATE POLICY "Super admins or tenant members can update business settings" 
ON public.business_settings 
FOR UPDATE 
USING (
  is_super_admin(auth.uid()) OR user_has_tenant_access(tenant_id)
)
WITH CHECK (
  is_super_admin(auth.uid()) OR user_has_tenant_access(tenant_id)
);

-- Delete policy: super_admin can delete any tenant's settings, tenant members can delete their own
CREATE POLICY "Super admins or tenant members can delete business settings" 
ON public.business_settings 
FOR DELETE 
USING (
  is_super_admin(auth.uid()) OR user_has_tenant_access(tenant_id)
);