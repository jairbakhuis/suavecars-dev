-- Add policy for public/anonymous users to create contracts when booking
CREATE POLICY "Public can create contracts with tenant"
ON public.contracts
FOR INSERT
TO anon, authenticated
WITH CHECK (tenant_id IS NOT NULL);

-- Add policy for public/anonymous users to create invoices when booking
CREATE POLICY "Public can create invoices with tenant"
ON public.invoices
FOR INSERT
TO anon, authenticated
WITH CHECK (tenant_id IS NOT NULL);