-- Create fuel level enum
CREATE TYPE public.fuel_level AS ENUM ('empty', 'quarter', 'half', 'three_quarters', 'full');

-- Create vehicle inspection records table for check-out/check-in
CREATE TABLE public.vehicle_inspections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  reservation_id UUID NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  inspection_type TEXT NOT NULL CHECK (inspection_type IN ('check_out', 'check_in')),
  mileage INTEGER NOT NULL,
  fuel_level fuel_level NOT NULL DEFAULT 'full',
  exterior_condition TEXT,
  interior_condition TEXT,
  photos TEXT[] DEFAULT '{}',
  notes TEXT,
  inspected_by TEXT,
  inspected_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.vehicle_inspections ENABLE ROW LEVEL SECURITY;

-- Create RLS policy
CREATE POLICY "Allow full access to vehicle_inspections" ON public.vehicle_inspections
FOR ALL USING (true) WITH CHECK (true);

-- Create rental extras/add-ons table
CREATE TABLE public.rental_extras (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  daily_rate NUMERIC NOT NULL DEFAULT 0,
  flat_fee NUMERIC DEFAULT 0,
  category TEXT CHECK (category IN ('insurance', 'equipment', 'service', 'fee')),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.rental_extras ENABLE ROW LEVEL SECURITY;

-- Create RLS policy
CREATE POLICY "Allow full access to rental_extras" ON public.rental_extras
FOR ALL USING (true) WITH CHECK (true);

-- Create junction table for reservation extras
CREATE TABLE public.reservation_extras (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  reservation_id UUID NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
  rental_extra_id UUID NOT NULL REFERENCES public.rental_extras(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price NUMERIC NOT NULL,
  total_price NUMERIC NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(reservation_id, rental_extra_id)
);

-- Enable RLS
ALTER TABLE public.reservation_extras ENABLE ROW LEVEL SECURITY;

-- Create RLS policy
CREATE POLICY "Allow full access to reservation_extras" ON public.reservation_extras
FOR ALL USING (true) WITH CHECK (true);

-- Create storage bucket for inspection photos
INSERT INTO storage.buckets (id, name, public) VALUES ('inspection-photos', 'inspection-photos', true);

-- Create storage policies for inspection photos
CREATE POLICY "Inspection photos are publicly accessible"
ON storage.objects FOR SELECT
USING (bucket_id = 'inspection-photos');

CREATE POLICY "Anyone can upload inspection photos"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'inspection-photos');

CREATE POLICY "Anyone can update inspection photos"
ON storage.objects FOR UPDATE
USING (bucket_id = 'inspection-photos');

-- Create storage bucket for signatures
INSERT INTO storage.buckets (id, name, public) VALUES ('signatures', 'signatures', true);

-- Create storage policies for signatures
CREATE POLICY "Signatures are publicly accessible"
ON storage.objects FOR SELECT
USING (bucket_id = 'signatures');

CREATE POLICY "Anyone can upload signatures"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'signatures');

-- Add triggers for updated_at
CREATE TRIGGER update_vehicle_inspections_updated_at
BEFORE UPDATE ON public.vehicle_inspections
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_rental_extras_updated_at
BEFORE UPDATE ON public.rental_extras
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create indexes for better performance
CREATE INDEX idx_vehicle_inspections_reservation ON public.vehicle_inspections(reservation_id);
CREATE INDEX idx_vehicle_inspections_vehicle ON public.vehicle_inspections(vehicle_id);
CREATE INDEX idx_reservation_extras_reservation ON public.reservation_extras(reservation_id);

-- Insert default rental extras
INSERT INTO public.rental_extras (name, description, daily_rate, flat_fee, category) VALUES
('Basic Insurance', 'Collision damage waiver with standard deductible', 15.00, 0, 'insurance'),
('Full Insurance', 'Zero deductible comprehensive coverage', 25.00, 0, 'insurance'),
('GPS Navigation', 'Portable GPS navigation device', 8.00, 0, 'equipment'),
('Child Seat', 'Infant or toddler car seat', 10.00, 0, 'equipment'),
('Booster Seat', 'Booster seat for older children', 7.00, 0, 'equipment'),
('Additional Driver', 'Add an extra authorized driver', 10.00, 0, 'service'),
('Roadside Assistance', '24/7 roadside assistance coverage', 5.00, 0, 'service'),
('Late Return Fee', 'Charge for returning after scheduled time', 0, 50.00, 'fee'),
('Early Pickup Fee', 'Charge for early morning pickup (before 8am)', 0, 25.00, 'fee'),
('Airport Delivery', 'Vehicle delivery to airport', 0, 35.00, 'service');