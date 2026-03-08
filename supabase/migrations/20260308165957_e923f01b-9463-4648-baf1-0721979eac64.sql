
-- Add 'sold' to vehicle_status enum
ALTER TYPE vehicle_status ADD VALUE IF NOT EXISTS 'sold';

-- Add sold_amount and sold_at columns to vehicles
ALTER TABLE public.vehicles ADD COLUMN IF NOT EXISTS sold_amount numeric DEFAULT NULL;
ALTER TABLE public.vehicles ADD COLUMN IF NOT EXISTS sold_at timestamp with time zone DEFAULT NULL;
