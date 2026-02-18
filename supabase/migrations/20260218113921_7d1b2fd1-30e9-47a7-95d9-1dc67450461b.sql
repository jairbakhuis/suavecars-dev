
-- 1. Add unique index on (email, tenant_id) to prevent future duplicates
CREATE UNIQUE INDEX IF NOT EXISTS clients_email_tenant_unique
  ON public.clients (email, tenant_id)
  WHERE email IS NOT NULL AND tenant_id IS NOT NULL;

-- 2. Allow public to SELECT clients (needed for deduplication lookup during checkout)
CREATE POLICY "Public can lookup clients"
  ON public.clients FOR SELECT
  USING (true);

-- 3. Make the driver-license-images bucket public so stored URLs work directly
UPDATE storage.buckets SET public = true WHERE id = 'driver-license-images';
