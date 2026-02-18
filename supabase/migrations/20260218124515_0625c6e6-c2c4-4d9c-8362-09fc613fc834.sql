-- Allow public to update driver license image URL on clients table
-- This is needed when customers upload their license during checkout
CREATE POLICY "Public can update client license image"
  ON public.clients
  FOR UPDATE
  USING (true)
  WITH CHECK (true);