-- Drop the incorrect policy
DROP POLICY IF EXISTS "Public can create clients with tenant" ON public.clients;

-- Recreate with proper INSERT command
CREATE POLICY "Public can create clients with tenant" 
ON public.clients 
FOR INSERT 
TO anon, authenticated
WITH CHECK (tenant_id IS NOT NULL);