ALTER TABLE public.invoice_items ADD COLUMN is_taxable boolean NOT NULL DEFAULT true;

-- Update existing fee and damage items to non-taxable
UPDATE public.invoice_items SET is_taxable = false WHERE line_type IN ('fee', 'other');
