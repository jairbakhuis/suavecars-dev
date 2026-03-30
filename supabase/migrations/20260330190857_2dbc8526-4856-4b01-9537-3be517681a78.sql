
ALTER TABLE public.invoice_items
  ADD COLUMN paid_at date,
  ADD COLUMN paid_via_payment_id uuid REFERENCES public.payment_records(id);

CREATE INDEX idx_invoice_items_paid_via ON public.invoice_items (paid_via_payment_id);
