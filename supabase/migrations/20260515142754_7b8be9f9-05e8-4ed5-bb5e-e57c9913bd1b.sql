-- Add hidden_from_website flag to vehicles
ALTER TABLE public.vehicles
  ADD COLUMN IF NOT EXISTS hidden_from_website boolean NOT NULL DEFAULT false;

-- Recreate vehicles_public view to expose flags so the public site can filter
DROP VIEW IF EXISTS public.vehicles_public;
CREATE VIEW public.vehicles_public
WITH (security_invoker = on) AS
SELECT
  id,
  car_model_id,
  status,
  color,
  tenant_id,
  created_at,
  hidden_from_website,
  is_placeholder
FROM public.vehicles;