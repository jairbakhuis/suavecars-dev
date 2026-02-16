
-- Fix 1: Restrict periodic-inspection-documents to authenticated users only
DROP POLICY IF EXISTS "Anyone can view periodic inspection documents" ON storage.objects;

CREATE POLICY "Authenticated can view periodic inspection documents"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'periodic-inspection-documents');

-- Fix 2: Create server-side validation for reservation extras pricing
CREATE OR REPLACE FUNCTION public.validate_reservation_extras_pricing()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  actual_daily_rate numeric;
  actual_flat_fee numeric;
BEGIN
  -- Get actual pricing from rental_extras
  SELECT daily_rate, COALESCE(flat_fee, 0) INTO actual_daily_rate, actual_flat_fee
  FROM rental_extras WHERE id = NEW.rental_extra_id;

  IF actual_daily_rate IS NULL THEN
    RAISE EXCEPTION 'Rental extra not found';
  END IF;

  -- Validate unit_price matches actual daily rate
  IF ABS(NEW.unit_price - actual_daily_rate) > 0.01 THEN
    RAISE EXCEPTION 'Unit price (%) does not match extra rate (%)', NEW.unit_price, actual_daily_rate;
  END IF;

  -- Validate total_price is reasonable (unit_price * quantity minimum)
  IF NEW.total_price < (NEW.unit_price * NEW.quantity) - 0.01 THEN
    RAISE EXCEPTION 'Total price (%) is less than expected (%)', NEW.total_price, NEW.unit_price * NEW.quantity;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_reservation_extras_pricing_trigger
  BEFORE INSERT ON public.reservation_extras
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_reservation_extras_pricing();
