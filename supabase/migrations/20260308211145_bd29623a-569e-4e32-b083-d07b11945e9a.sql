
-- Add status date fields to vehicles table
ALTER TABLE public.vehicles
  ADD COLUMN IF NOT EXISTS status_start_date date,
  ADD COLUMN IF NOT EXISTS status_end_date date,
  ADD COLUMN IF NOT EXISTS status_notes text;

-- Create trigger to auto-clear status date fields when status changes away from maintenance/reserved
CREATE OR REPLACE FUNCTION public.auto_clear_vehicle_status_dates()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- If status changed to something other than maintenance/reserved, clear date fields
  IF NEW.status NOT IN ('maintenance', 'reserved') THEN
    NEW.status_start_date := NULL;
    NEW.status_end_date := NULL;
    NEW.status_notes := NULL;
  END IF;

  -- Validate: end_date must be >= start_date when both are set
  IF NEW.status_end_date IS NOT NULL AND NEW.status_start_date IS NOT NULL AND NEW.status_end_date < NEW.status_start_date THEN
    RAISE EXCEPTION 'status_end_date must be >= status_start_date';
  END IF;

  -- Validate status_notes max length
  IF NEW.status_notes IS NOT NULL AND length(NEW.status_notes) > 200 THEN
    NEW.status_notes := left(NEW.status_notes, 200);
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_auto_clear_vehicle_status_dates
  BEFORE INSERT OR UPDATE ON public.vehicles
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_clear_vehicle_status_dates();

-- Create is_vehicle_available function
CREATE OR REPLACE FUNCTION public.is_vehicle_available(
  _vehicle_id uuid,
  _rental_start timestamptz,
  _rental_end timestamptz
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM public.vehicles v
    WHERE v.id = _vehicle_id
      AND v.status IN ('maintenance', 'reserved')
      AND (
        -- No end date = indefinitely blocked
        v.status_end_date IS NULL
        OR (
          -- Future start date: only block if rental overlaps the blocked period
          -- But also if no start_date is set, treat as blocked from now
          _rental_start::date <= v.status_end_date
          AND _rental_end::date >= COALESCE(v.status_start_date, CURRENT_DATE)
        )
      )
  );
$$;
