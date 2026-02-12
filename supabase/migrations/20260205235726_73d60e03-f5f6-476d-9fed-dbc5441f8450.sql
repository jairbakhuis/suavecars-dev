-- Drop and recreate with correct syntax
DROP POLICY IF EXISTS "Public can create clients with tenant" ON public.clients;

CREATE POLICY "Anon can insert clients" 
ON public.clients 
FOR INSERT 
TO anon
WITH CHECK (tenant_id IS NOT NULL);