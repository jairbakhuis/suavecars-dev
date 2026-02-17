
INSERT INTO storage.buckets (id, name, public) VALUES ('driver-license-images', 'driver-license-images', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public can upload driver license images"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'driver-license-images');

CREATE POLICY "Admins can view driver license images"
ON storage.objects FOR SELECT
USING (bucket_id = 'driver-license-images' AND (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role)));

CREATE POLICY "Admins can delete driver license images"
ON storage.objects FOR DELETE
USING (bucket_id = 'driver-license-images' AND (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role)));
