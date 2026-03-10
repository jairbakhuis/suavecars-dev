
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS free_day_mode text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS free_day_minimum_days integer DEFAULT 3;
