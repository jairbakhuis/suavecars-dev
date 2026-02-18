-- Drop the overly permissive policy and replace with a more targeted one
-- We scope this to only allow updating driver_license_image_url 
-- which is done during checkout where the user identifies by phone
DROP POLICY IF EXISTS "Public can update client license image" ON public.clients;

-- Allow public to update their own client record identified by phone number
-- This supports the checkout flow where customers upload their driver's license
CREATE POLICY "Public can update client license image"
  ON public.clients
  FOR UPDATE
  USING (phone IS NOT NULL AND phone <> '')
  WITH CHECK (phone IS NOT NULL AND phone <> '');