ALTER TABLE public.invoices 
  ADD COLUMN IF NOT EXISTS paid_date date,
  ADD COLUMN IF NOT EXISTS last_exported_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS export_hash text;