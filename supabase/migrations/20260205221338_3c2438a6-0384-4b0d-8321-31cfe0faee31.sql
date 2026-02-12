-- Drop the existing ALL policy and create separate policies for each operation
DROP POLICY IF EXISTS "Tenant members can manage business settings" ON public.business_settings;

-- Create INSERT policy that allows inserting when user has access to the tenant they're inserting for
CREATE POLICY "Tenant members can insert business settings" 
ON public.business_settings 
FOR INSERT 
TO authenticated
WITH CHECK (
  tenant_id IS NOT NULL AND user_has_tenant_access(tenant_id)
);

-- Create UPDATE policy for updating existing settings
CREATE POLICY "Tenant members can update business settings" 
ON public.business_settings 
FOR UPDATE 
TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- Create DELETE policy
CREATE POLICY "Tenant members can delete business settings" 
ON public.business_settings 
FOR DELETE 
TO authenticated
USING (user_has_tenant_access(tenant_id));

-- Create SELECT policy for authenticated users to see their tenant's settings
CREATE POLICY "Tenant members can view their business settings" 
ON public.business_settings 
FOR SELECT 
TO authenticated
USING (user_has_tenant_access(tenant_id));