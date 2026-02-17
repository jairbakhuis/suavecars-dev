-- Allow public to update (upsert) driver license images
CREATE POLICY "Public can update driver license images"
ON storage.objects FOR UPDATE
USING (bucket_id = 'driver-license-images');

-- Allow public to update client license info during checkout
CREATE POLICY "Public can update client license info"
ON public.clients FOR UPDATE
USING (true)
WITH CHECK (
  first_name IS NOT NULL AND first_name <> '' AND
  last_name IS NOT NULL AND last_name <> '' AND
  phone IS NOT NULL AND phone <> ''
);