ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'admin';
CREATE INDEX IF NOT EXISTS idx_reservations_source ON public.reservations(source);