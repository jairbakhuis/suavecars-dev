-- Create vehicle_insurance table
CREATE TABLE public.vehicle_insurance (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  policy_number TEXT NOT NULL,
  provider TEXT NOT NULL,
  coverage_type TEXT,
  premium_amount NUMERIC NOT NULL DEFAULT 0,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  document_url TEXT,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.vehicle_insurance ENABLE ROW LEVEL SECURITY;

-- Create policy for full access
CREATE POLICY "Allow full access to vehicle_insurance"
ON public.vehicle_insurance
FOR ALL
USING (true)
WITH CHECK (true);

-- Create trigger for updated_at
CREATE TRIGGER update_vehicle_insurance_updated_at
BEFORE UPDATE ON public.vehicle_insurance
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create storage bucket for insurance documents
INSERT INTO storage.buckets (id, name, public) VALUES ('insurance-documents', 'insurance-documents', true);

-- Create storage policies
CREATE POLICY "Insurance documents are publicly accessible"
ON storage.objects FOR SELECT
USING (bucket_id = 'insurance-documents');

CREATE POLICY "Anyone can upload insurance documents"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'insurance-documents');

CREATE POLICY "Anyone can update insurance documents"
ON storage.objects FOR UPDATE
USING (bucket_id = 'insurance-documents');

CREATE POLICY "Anyone can delete insurance documents"
ON storage.objects FOR DELETE
USING (bucket_id = 'insurance-documents');