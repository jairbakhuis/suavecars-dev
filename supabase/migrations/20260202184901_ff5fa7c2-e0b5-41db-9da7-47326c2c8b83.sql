-- Create storage bucket for signed contracts
INSERT INTO storage.buckets (id, name, public) 
VALUES ('signed-contracts', 'signed-contracts', true)
ON CONFLICT (id) DO NOTHING;

-- Create policy for uploading signed contracts
CREATE POLICY "Allow public access to signed contracts"
ON storage.objects FOR SELECT
USING (bucket_id = 'signed-contracts');

CREATE POLICY "Allow uploading signed contracts"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'signed-contracts');

CREATE POLICY "Allow updating signed contracts"
ON storage.objects FOR UPDATE
USING (bucket_id = 'signed-contracts');

CREATE POLICY "Allow deleting signed contracts"
ON storage.objects FOR DELETE
USING (bucket_id = 'signed-contracts');