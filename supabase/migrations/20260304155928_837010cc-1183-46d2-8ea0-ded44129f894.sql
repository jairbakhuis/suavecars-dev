ALTER TABLE public.reservations 
  ADD COLUMN has_separate_biller boolean NOT NULL DEFAULT false,
  ADD COLUMN biller_name text,
  ADD COLUMN biller_email text,
  ADD COLUMN biller_address text;