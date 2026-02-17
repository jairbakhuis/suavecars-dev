
-- Make address optional
ALTER TABLE public.pickup_locations ALTER COLUMN address DROP NOT NULL;

-- Add flag for requiring customer address
ALTER TABLE public.pickup_locations 
  ADD COLUMN requires_customer_address boolean DEFAULT false;

-- Add customer-provided location details to reservations
ALTER TABLE public.reservations 
  ADD COLUMN pickup_location_details text;
