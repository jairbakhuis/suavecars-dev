
-- Add icon column to rental_extras
ALTER TABLE public.rental_extras ADD COLUMN IF NOT EXISTS icon text;

-- Add icon column to car_categories
ALTER TABLE public.car_categories ADD COLUMN IF NOT EXISTS icon text;

-- Add icon column to extra_categories
ALTER TABLE public.extra_categories ADD COLUMN IF NOT EXISTS icon text;

-- Add icon column to config_options
ALTER TABLE public.config_options ADD COLUMN IF NOT EXISTS icon text;
