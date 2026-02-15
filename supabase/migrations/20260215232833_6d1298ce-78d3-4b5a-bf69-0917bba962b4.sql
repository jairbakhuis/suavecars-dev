-- Server-side validation trigger: ensures reservation daily_rate matches the car model's actual rate
-- and total_amount is at least daily_rate * days (prevents client-side price manipulation)
CREATE OR REPLACE FUNCTION public.validate_reservation_pricing()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actual_daily_rate numeric;
  rental_days integer;
  min_expected_total numeric;
BEGIN
  -- Look up the actual daily rate from the car model via the vehicle
  SELECT cm.daily_rate INTO actual_daily_rate
  FROM vehicles v
  JOIN car_models cm ON cm.id = v.car_model_id
  WHERE v.id = NEW.vehicle_id;

  IF actual_daily_rate IS NULL THEN
    RAISE EXCEPTION 'Vehicle not found or has no associated car model';
  END IF;

  -- Enforce that daily_rate matches the car model rate (allow small rounding tolerance)
  IF ABS(NEW.daily_rate - actual_daily_rate) > 0.01 THEN
    RAISE EXCEPTION 'Daily rate (%) does not match vehicle rate (%)', NEW.daily_rate, actual_daily_rate;
  END IF;

  -- Calculate minimum expected total (just rental, without extras/fees which add on top)
  rental_days := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (NEW.end_date - NEW.start_date)) / 86400));
  min_expected_total := actual_daily_rate * rental_days;

  -- Total must be at least the rental cost (extras/fees can only increase it)
  IF NEW.total_amount < min_expected_total - 0.01 THEN
    RAISE EXCEPTION 'Total amount (%) is less than minimum rental cost (%)', NEW.total_amount, min_expected_total;
  END IF;

  RETURN NEW;
END;
$$;

-- Apply trigger on INSERT only (admin updates via service role bypass RLS anyway)
CREATE TRIGGER validate_reservation_pricing_trigger
BEFORE INSERT ON public.reservations
FOR EACH ROW
EXECUTE FUNCTION public.validate_reservation_pricing();
