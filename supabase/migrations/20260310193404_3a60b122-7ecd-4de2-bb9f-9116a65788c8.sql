ALTER TABLE public.coupons ADD COLUMN IF NOT EXISTS rental_period_start date DEFAULT NULL;
ALTER TABLE public.coupons ADD COLUMN IF NOT EXISTS rental_period_end date DEFAULT NULL;