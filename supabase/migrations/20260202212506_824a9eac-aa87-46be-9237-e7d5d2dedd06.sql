-- Add signature fields to vehicle_inspections table for return document signing
ALTER TABLE public.vehicle_inspections 
ADD COLUMN IF NOT EXISTS signature_url text,
ADD COLUMN IF NOT EXISTS signed_at timestamp with time zone;