
ALTER TABLE public.car_models
  ADD COLUMN IF NOT EXISTS is_placeholder boolean NOT NULL DEFAULT false;

-- Mark backfilled placeholder car models
UPDATE public.car_models cm
SET is_placeholder = true
WHERE cm.id IN (
  SELECT v.car_model_id FROM public.vehicles v WHERE v.is_placeholder = true
);
