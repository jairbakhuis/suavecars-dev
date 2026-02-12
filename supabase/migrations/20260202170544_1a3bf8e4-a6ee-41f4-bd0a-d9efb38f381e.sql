-- Create storage bucket for car model images
INSERT INTO storage.buckets (id, name, public) 
VALUES ('car-model-images', 'car-model-images', true)
ON CONFLICT (id) DO NOTHING;

-- Create policy for public read access
CREATE POLICY "Car model images are publicly accessible" 
ON storage.objects 
FOR SELECT 
USING (bucket_id = 'car-model-images');

-- Create policy for authenticated uploads
CREATE POLICY "Anyone can upload car model images" 
ON storage.objects 
FOR INSERT 
WITH CHECK (bucket_id = 'car-model-images');

-- Create policy for updates
CREATE POLICY "Anyone can update car model images" 
ON storage.objects 
FOR UPDATE 
USING (bucket_id = 'car-model-images');

-- Create policy for deletions
CREATE POLICY "Anyone can delete car model images" 
ON storage.objects 
FOR DELETE 
USING (bucket_id = 'car-model-images');