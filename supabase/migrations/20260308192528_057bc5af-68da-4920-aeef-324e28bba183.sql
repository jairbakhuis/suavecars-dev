
-- Step 1: Drop the constraint
ALTER TABLE public.customer_exceptions
  DROP CONSTRAINT customer_exceptions_tenant_id_client_id_rental_extra_id_key;

-- Step 2: Add new columns
ALTER TABLE public.customer_exceptions
  ADD COLUMN target_type text NOT NULL DEFAULT 'extra',
  ADD COLUMN fuel_tolerance_eighths integer;

-- Step 3: Make rental_extra_id nullable
ALTER TABLE public.customer_exceptions
  ALTER COLUMN rental_extra_id DROP NOT NULL;

-- Step 4: Create partial unique indexes
CREATE UNIQUE INDEX customer_exceptions_extra_unique 
  ON public.customer_exceptions (tenant_id, client_id, rental_extra_id) 
  WHERE target_type = 'extra' AND rental_extra_id IS NOT NULL;

CREATE UNIQUE INDEX customer_exceptions_fuel_unique 
  ON public.customer_exceptions (tenant_id, client_id) 
  WHERE target_type = 'fuel';

-- Step 5: Update validation trigger
CREATE OR REPLACE FUNCTION public.validate_customer_exception()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.target_type NOT IN ('extra', 'fuel') THEN
    RAISE EXCEPTION 'Invalid target_type: %', NEW.target_type;
  END IF;

  IF NEW.target_type = 'extra' THEN
    IF NEW.rental_extra_id IS NULL THEN
      RAISE EXCEPTION 'rental_extra_id is required for extra-type exceptions';
    END IF;
    NEW.fuel_tolerance_eighths := NULL;

    IF NEW.exception_type NOT IN ('free', 'fixed_price', 'percentage_off') THEN
      RAISE EXCEPTION 'Invalid exception_type for extra: %', NEW.exception_type;
    END IF;

    IF NEW.exception_type = 'free' THEN
      NEW.custom_price := NULL;
      NEW.discount_percentage := NULL;
    ELSIF NEW.exception_type = 'fixed_price' THEN
      IF NEW.custom_price IS NULL OR NEW.custom_price < 0 THEN
        RAISE EXCEPTION 'custom_price must be >= 0 for fixed_price type';
      END IF;
      NEW.discount_percentage := NULL;
    ELSIF NEW.exception_type = 'percentage_off' THEN
      IF NEW.discount_percentage IS NULL OR NEW.discount_percentage < 1 OR NEW.discount_percentage > 100 THEN
        RAISE EXCEPTION 'discount_percentage must be between 1 and 100';
      END IF;
      NEW.custom_price := NULL;
    END IF;

  ELSIF NEW.target_type = 'fuel' THEN
    NEW.rental_extra_id := NULL;
    NEW.custom_price := NULL;
    NEW.discount_percentage := NULL;

    IF NEW.exception_type NOT IN ('free', 'fuel_tolerance') THEN
      RAISE EXCEPTION 'Invalid exception_type for fuel: %. Must be free or fuel_tolerance', NEW.exception_type;
    END IF;

    IF NEW.exception_type = 'fuel_tolerance' THEN
      IF NEW.fuel_tolerance_eighths IS NULL OR NEW.fuel_tolerance_eighths < 1 OR NEW.fuel_tolerance_eighths > 8 THEN
        RAISE EXCEPTION 'fuel_tolerance_eighths must be between 1 and 8';
      END IF;
    ELSE
      NEW.fuel_tolerance_eighths := NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
