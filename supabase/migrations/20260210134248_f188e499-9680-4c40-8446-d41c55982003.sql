
-- =============================================
-- FIX: Storage bucket policies - restrict writes to authenticated users
-- =============================================

-- Drop all overly permissive storage policies for writes/deletes

-- car-model-images: keep public read, restrict write/delete
DROP POLICY IF EXISTS "Anyone can upload car model images" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can update car model images" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can delete car model images" ON storage.objects;

CREATE POLICY "Authenticated can upload car model images"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'car-model-images');

CREATE POLICY "Authenticated can update car model images"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'car-model-images');

CREATE POLICY "Authenticated can delete car model images"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'car-model-images');

-- inspection-photos: restrict all access to authenticated
DROP POLICY IF EXISTS "Inspection photos are publicly accessible" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can upload inspection photos" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can update inspection photos" ON storage.objects;

CREATE POLICY "Authenticated can view inspection photos"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'inspection-photos');

CREATE POLICY "Authenticated can upload inspection photos"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'inspection-photos');

CREATE POLICY "Authenticated can update inspection photos"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'inspection-photos');

CREATE POLICY "Authenticated can delete inspection photos"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'inspection-photos');

-- insurance-documents: restrict all access to authenticated
DROP POLICY IF EXISTS "Insurance documents are publicly accessible" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can upload insurance documents" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can update insurance documents" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can delete insurance documents" ON storage.objects;

CREATE POLICY "Authenticated can view insurance documents"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'insurance-documents');

CREATE POLICY "Authenticated can upload insurance documents"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'insurance-documents');

CREATE POLICY "Authenticated can update insurance documents"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'insurance-documents');

CREATE POLICY "Authenticated can delete insurance documents"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'insurance-documents');

-- signatures: keep anon INSERT (needed for public checkout), restrict rest to authenticated
DROP POLICY IF EXISTS "Signatures are publicly accessible" ON storage.objects;

CREATE POLICY "Authenticated can view signatures"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'signatures');

-- maintenance-documents: restrict all to authenticated
DROP POLICY IF EXISTS "Allow public read access to maintenance documents" ON storage.objects;
DROP POLICY IF EXISTS "Allow uploads to maintenance documents" ON storage.objects;
DROP POLICY IF EXISTS "Allow updates to maintenance documents" ON storage.objects;
DROP POLICY IF EXISTS "Allow deletes from maintenance documents" ON storage.objects;

CREATE POLICY "Authenticated can view maintenance documents"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'maintenance-documents');

CREATE POLICY "Authenticated can upload maintenance documents"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'maintenance-documents');

CREATE POLICY "Authenticated can update maintenance documents"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'maintenance-documents');

CREATE POLICY "Authenticated can delete maintenance documents"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'maintenance-documents');

-- signed-contracts: restrict all to authenticated
DROP POLICY IF EXISTS "Allow public access to signed contracts" ON storage.objects;
DROP POLICY IF EXISTS "Allow uploading signed contracts" ON storage.objects;
DROP POLICY IF EXISTS "Allow updating signed contracts" ON storage.objects;
DROP POLICY IF EXISTS "Allow deleting signed contracts" ON storage.objects;

CREATE POLICY "Authenticated can view signed contracts"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'signed-contracts');

CREATE POLICY "Authenticated can upload signed contracts"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'signed-contracts');

CREATE POLICY "Authenticated can update signed contracts"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'signed-contracts');

CREATE POLICY "Authenticated can delete signed contracts"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'signed-contracts');

-- website-assets: keep public read, restrict writes to authenticated
DROP POLICY IF EXISTS "Authenticated users can upload website assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update website assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete website assets" ON storage.objects;

CREATE POLICY "Auth users can upload website assets"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'website-assets');

CREATE POLICY "Auth users can update website assets"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'website-assets');

CREATE POLICY "Auth users can delete website assets"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'website-assets');
