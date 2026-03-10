CREATE POLICY "Public can view vehicles via public view"
ON public.vehicles
FOR SELECT
TO public
USING (true);