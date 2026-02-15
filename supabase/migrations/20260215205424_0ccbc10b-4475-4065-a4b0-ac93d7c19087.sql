
-- Create table for periodic vehicle inspections (APK/MOT/technical inspection)
CREATE TABLE public.vehicle_periodic_inspections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
  inspection_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  inspector_name TEXT,
  inspection_station TEXT,
  result TEXT NOT NULL DEFAULT 'passed',
  cost NUMERIC NOT NULL DEFAULT 0,
  document_url TEXT,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.vehicle_periodic_inspections ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Admins can manage vehicle periodic inspections"
  ON public.vehicle_periodic_inspections
  FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- Trigger for updated_at
CREATE TRIGGER update_vehicle_periodic_inspections_updated_at
  BEFORE UPDATE ON public.vehicle_periodic_inspections
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Create storage bucket for inspection documents
INSERT INTO storage.buckets (id, name, public) VALUES ('periodic-inspection-documents', 'periodic-inspection-documents', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Anyone can view periodic inspection documents"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'periodic-inspection-documents');

CREATE POLICY "Authenticated users can upload periodic inspection documents"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'periodic-inspection-documents' AND auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can update periodic inspection documents"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'periodic-inspection-documents' AND auth.role() = 'authenticated');
