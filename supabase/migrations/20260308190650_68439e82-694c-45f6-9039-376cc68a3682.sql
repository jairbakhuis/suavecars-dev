
-- Create customer_exceptions table
CREATE TABLE public.customer_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  rental_extra_id uuid NOT NULL REFERENCES public.rental_extras(id) ON DELETE CASCADE,
  exception_type text NOT NULL,
  custom_price numeric(10,2),
  discount_percentage numeric(5,2),
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, client_id, rental_extra_id)
);

-- Validation trigger for exception fields
CREATE OR REPLACE FUNCTION public.validate_customer_exception()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.exception_type NOT IN ('free', 'fixed_price', 'percentage_off') THEN
    RAISE EXCEPTION 'Invalid exception_type: %', NEW.exception_type;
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

  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_customer_exception_trigger
  BEFORE INSERT OR UPDATE ON public.customer_exceptions
  FOR EACH ROW EXECUTE FUNCTION public.validate_customer_exception();

-- Updated_at trigger
CREATE TRIGGER update_customer_exceptions_updated_at
  BEFORE UPDATE ON public.customer_exceptions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Enable RLS
ALTER TABLE public.customer_exceptions ENABLE ROW LEVEL SECURITY;

-- RLS policies matching existing admin pattern
CREATE POLICY "Admins can manage customer exceptions"
  ON public.customer_exceptions
  FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- Add snapshot columns to reservation_extras
ALTER TABLE public.reservation_extras
  ADD COLUMN original_price numeric(10,2),
  ADD COLUMN applied_price numeric(10,2),
  ADD COLUMN exception_type text,
  ADD COLUMN exception_id uuid REFERENCES public.customer_exceptions(id) ON DELETE SET NULL,
  ADD COLUMN savings_amount numeric(10,2);
