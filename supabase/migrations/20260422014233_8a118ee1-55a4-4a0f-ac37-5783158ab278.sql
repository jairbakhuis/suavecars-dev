-- Add extra_type column with check constraint
ALTER TABLE public.rental_extras
  ADD COLUMN IF NOT EXISTS extra_type text NOT NULL DEFAULT 'other';

ALTER TABLE public.rental_extras
  DROP CONSTRAINT IF EXISTS rental_extras_extra_type_check;

ALTER TABLE public.rental_extras
  ADD CONSTRAINT rental_extras_extra_type_check
  CHECK (extra_type IN ('additional_driver', 'child_seat', 'other'));

-- Only one active special-type extra per tenant
CREATE UNIQUE INDEX IF NOT EXISTS rental_extras_one_special_per_tenant
  ON public.rental_extras (tenant_id, extra_type)
  WHERE extra_type <> 'other' AND is_active = true;