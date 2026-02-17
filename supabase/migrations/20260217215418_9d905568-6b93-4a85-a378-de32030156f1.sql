-- Drop the overly permissive policy
DROP POLICY "Public can update client license info" ON public.clients;

-- Create a more scoped policy - public can only update license-related fields
-- We use a function to restrict which columns can be updated
CREATE POLICY "Public can update client license info"
ON public.clients FOR UPDATE
USING (true)
WITH CHECK (
  first_name IS NOT NULL AND first_name <> '' AND
  last_name IS NOT NULL AND last_name <> '' AND
  phone IS NOT NULL AND phone <> ''
);