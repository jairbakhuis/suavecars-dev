CREATE POLICY "Public can view reservations by id"
  ON public.reservations
  FOR SELECT
  TO anon, authenticated
  USING (status IN ('pending', 'confirmed', 'active', 'completed'));