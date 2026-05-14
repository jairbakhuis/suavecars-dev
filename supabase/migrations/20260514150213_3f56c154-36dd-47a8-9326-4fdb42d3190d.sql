
ALTER TABLE public.vehicles
  ADD COLUMN IF NOT EXISTS is_placeholder boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS vehicles_one_placeholder_per_tenant
  ON public.vehicles(tenant_id)
  WHERE is_placeholder = true;

CREATE OR REPLACE FUNCTION public.is_vehicle_available(_vehicle_id uuid, _rental_start timestamp with time zone, _rental_end timestamp with time zone)
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT
    COALESCE((SELECT is_placeholder FROM public.vehicles WHERE id = _vehicle_id), false)
    OR NOT EXISTS (
      SELECT 1 FROM public.vehicles v
      WHERE v.id = _vehicle_id
        AND v.status IN ('maintenance', 'reserved')
        AND (
          v.status_end_date IS NULL
          OR (
            _rental_start::date <= v.status_end_date
            AND _rental_end::date >= COALESCE(v.status_start_date, CURRENT_DATE)
          )
        )
    );
$function$;

CREATE OR REPLACE FUNCTION public.count_tenant_vehicles(_tenant_id uuid)
 RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT COUNT(*)::integer FROM public.vehicles
  WHERE tenant_id = _tenant_id AND is_placeholder = false;
$function$;

DO $$
DECLARE
  t RECORD;
  new_model_id uuid;
  unique_plate text;
BEGIN
  FOR t IN
    SELECT DISTINCT tenant_id FROM public.vehicles
    WHERE tenant_id IS NOT NULL
      AND tenant_id NOT IN (
        SELECT tenant_id FROM public.vehicles WHERE is_placeholder = true AND tenant_id IS NOT NULL
      )
  LOOP
    unique_plate := 'PLACEHOLDER-' || substring(t.tenant_id::text from 1 for 8);

    INSERT INTO public.car_models (tenant_id, brand, model, year, daily_rate, seats, transmission, fuel_type)
    VALUES (t.tenant_id, 'Internal', 'Placeholder', NULL, 0, 5, 'automatic', 'petrol')
    RETURNING id INTO new_model_id;

    INSERT INTO public.vehicles (tenant_id, car_model_id, license_plate, status, is_placeholder)
    VALUES (t.tenant_id, new_model_id, unique_plate, 'available', true);
  END LOOP;
END $$;
