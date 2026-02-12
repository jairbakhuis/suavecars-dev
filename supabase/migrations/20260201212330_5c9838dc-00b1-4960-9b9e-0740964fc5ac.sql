-- Add pricing columns to pickup_locations table
ALTER TABLE public.pickup_locations 
ADD COLUMN pickup_fee numeric DEFAULT 0,
ADD COLUMN dropoff_fee numeric DEFAULT 0;

-- Add comment for clarity
COMMENT ON COLUMN public.pickup_locations.pickup_fee IS 'Fee charged when customer picks up from this location';
COMMENT ON COLUMN public.pickup_locations.dropoff_fee IS 'Fee charged when customer drops off at this location';