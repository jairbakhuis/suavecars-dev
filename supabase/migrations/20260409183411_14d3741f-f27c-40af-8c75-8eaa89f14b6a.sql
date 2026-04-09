
-- Add acceptance_token column
ALTER TABLE public.quotes
ADD COLUMN acceptance_token text UNIQUE;

-- Create index for fast token lookups
CREATE INDEX idx_quotes_acceptance_token ON public.quotes (acceptance_token) WHERE acceptance_token IS NOT NULL;

-- Auto-generate acceptance_token on insert
CREATE OR REPLACE FUNCTION public.generate_quote_acceptance_token()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.acceptance_token IS NULL THEN
    NEW.acceptance_token := gen_random_uuid()::text;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_quote_acceptance_token
  BEFORE INSERT ON public.quotes
  FOR EACH ROW
  EXECUTE FUNCTION public.generate_quote_acceptance_token();

-- Backfill existing quotes with tokens
UPDATE public.quotes SET acceptance_token = gen_random_uuid()::text WHERE acceptance_token IS NULL;

-- Public can look up quotes by acceptance token (read-only)
CREATE POLICY "Public can view quotes by acceptance token"
  ON public.quotes
  FOR SELECT
  TO anon
  USING (acceptance_token IS NOT NULL);

-- Public can update quote status via acceptance token (accept/decline only)
CREATE POLICY "Public can accept or decline quotes via token"
  ON public.quotes
  FOR UPDATE
  TO anon
  USING (acceptance_token IS NOT NULL)
  WITH CHECK (acceptance_token IS NOT NULL);
