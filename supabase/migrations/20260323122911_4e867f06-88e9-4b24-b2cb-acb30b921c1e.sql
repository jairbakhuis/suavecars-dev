
-- Add discount percentage columns to car_models
ALTER TABLE public.car_models ADD COLUMN weekly_discount_percentage numeric DEFAULT NULL;
ALTER TABLE public.car_models ADD COLUMN monthly_discount_percentage numeric DEFAULT NULL;

-- Drop old fixed rate columns from car_models
ALTER TABLE public.car_models DROP COLUMN weekly_rate;
ALTER TABLE public.car_models DROP COLUMN monthly_rate;

-- Add migration acknowledged flag to tenants
ALTER TABLE public.tenants ADD COLUMN vehicle_discount_migration_acknowledged boolean NOT NULL DEFAULT false;
