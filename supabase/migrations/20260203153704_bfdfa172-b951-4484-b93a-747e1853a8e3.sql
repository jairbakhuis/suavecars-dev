-- Create vehicle_maintenance table
CREATE TABLE public.vehicle_maintenance (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  maintenance_type TEXT NOT NULL CHECK (maintenance_type IN ('preventive', 'repair', 'damage_repair')),
  description TEXT NOT NULL,
  cost NUMERIC NOT NULL DEFAULT 0,
  mileage_at_service INTEGER NOT NULL,
  service_date DATE NOT NULL DEFAULT CURRENT_DATE,
  service_provider TEXT,
  documents TEXT[] DEFAULT '{}',
  damage_report_id UUID REFERENCES public.damage_reports(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.vehicle_maintenance ENABLE ROW LEVEL SECURITY;

-- Create RLS policy
CREATE POLICY "Allow full access to vehicle_maintenance" 
ON public.vehicle_maintenance 
FOR ALL 
USING (true) 
WITH CHECK (true);

-- Create trigger for updated_at
CREATE TRIGGER update_vehicle_maintenance_updated_at
BEFORE UPDATE ON public.vehicle_maintenance
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Add last_maintenance_km to vehicles table
ALTER TABLE public.vehicles ADD COLUMN last_maintenance_km INTEGER DEFAULT 0;

-- Create storage bucket for maintenance documents
INSERT INTO storage.buckets (id, name, public) VALUES ('maintenance-documents', 'maintenance-documents', true);

-- Create storage policies for maintenance documents
CREATE POLICY "Allow public read access to maintenance documents"
ON storage.objects FOR SELECT
USING (bucket_id = 'maintenance-documents');

CREATE POLICY "Allow uploads to maintenance documents"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'maintenance-documents');

CREATE POLICY "Allow updates to maintenance documents"
ON storage.objects FOR UPDATE
USING (bucket_id = 'maintenance-documents');

CREATE POLICY "Allow deletes from maintenance documents"
ON storage.objects FOR DELETE
USING (bucket_id = 'maintenance-documents');

-- Insert default maintenance settings
INSERT INTO public.business_settings (key, value, label, description)
VALUES 
  ('maintenance_interval_km', '10000', 'Maintenance Interval (KM)', 'Kilometers between preventive maintenance services'),
  ('maintenance_reminder_km', '1000', 'Maintenance Reminder (KM)', 'How many kilometers before due to show reminder')
ON CONFLICT (key) DO NOTHING;