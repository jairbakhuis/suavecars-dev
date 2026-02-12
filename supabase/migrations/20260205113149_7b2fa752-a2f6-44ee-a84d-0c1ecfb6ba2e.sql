-- Create storage bucket for website assets (logo, etc.)
INSERT INTO storage.buckets (id, name, public)
VALUES ('website-assets', 'website-assets', true)
ON CONFLICT (id) DO NOTHING;

-- Create storage policy for public read access
CREATE POLICY "Public can view website assets"
ON storage.objects FOR SELECT
USING (bucket_id = 'website-assets');

-- Create storage policy for authenticated uploads (admin)
CREATE POLICY "Authenticated users can upload website assets"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'website-assets');

-- Create storage policy for authenticated updates
CREATE POLICY "Authenticated users can update website assets"
ON storage.objects FOR UPDATE
USING (bucket_id = 'website-assets');

-- Create storage policy for authenticated deletes
CREATE POLICY "Authenticated users can delete website assets"
ON storage.objects FOR DELETE
USING (bucket_id = 'website-assets');

-- Add website-specific settings to business_settings if they don't exist
INSERT INTO public.business_settings (key, value, label, description)
VALUES 
  ('website_logo_url', '', 'Website Logo', 'URL of the website logo'),
  ('business_name', '', 'Business Name', 'Name of the business displayed on the website'),
  ('business_phone', '', 'Phone Number', 'Business contact phone number'),
  ('business_email', '', 'Email Address', 'Business contact email address'),
  ('business_address', '', 'Address', 'Business physical address'),
  ('opening_hours_weekdays', '', 'Weekday Hours', 'Opening hours for Monday to Friday'),
  ('opening_hours_saturday', '', 'Saturday Hours', 'Opening hours for Saturday'),
  ('opening_hours_sunday', '', 'Sunday Hours', 'Opening hours for Sunday')
ON CONFLICT (key) DO NOTHING;