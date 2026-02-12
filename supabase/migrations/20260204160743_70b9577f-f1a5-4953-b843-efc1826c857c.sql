-- Create vehicle_road_tax table
CREATE TABLE public.vehicle_road_tax (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL DEFAULT 0,
  period_type TEXT NOT NULL CHECK (period_type IN ('half_year', 'full_year')),
  payment_date DATE NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.vehicle_road_tax ENABLE ROW LEVEL SECURITY;

-- Create policy for full access
CREATE POLICY "Allow full access to vehicle_road_tax"
ON public.vehicle_road_tax
FOR ALL
USING (true)
WITH CHECK (true);

-- Create trigger for updated_at
CREATE TRIGGER update_vehicle_road_tax_updated_at
BEFORE UPDATE ON public.vehicle_road_tax
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();