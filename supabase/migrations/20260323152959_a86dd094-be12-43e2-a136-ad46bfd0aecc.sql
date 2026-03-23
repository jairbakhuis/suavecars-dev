
-- Create payment_records table
CREATE TABLE public.payment_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL,
  amount numeric NOT NULL,
  payment_date date NOT NULL,
  payment_method text,
  notes text,
  zoho_payment_id text,
  zoho_synced_at timestamptz,
  zoho_sync_status text DEFAULT 'pending',
  zoho_sync_error text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.payment_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant staff can manage payment records"
  ON public.payment_records FOR ALL
  TO authenticated
  USING (is_tenant_staff(auth.uid(), tenant_id))
  WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

CREATE INDEX idx_payment_records_invoice_id ON public.payment_records (invoice_id);
CREATE INDEX idx_payment_records_tenant_id ON public.payment_records (tenant_id);

-- Migrate existing payments
INSERT INTO public.payment_records (invoice_id, tenant_id, amount, payment_date, payment_method, zoho_sync_status)
SELECT
  i.id,
  i.tenant_id,
  i.amount_paid,
  COALESCE(i.paid_date, i.updated_at::date),
  i.payment_method,
  CASE WHEN i.zoho_sync_status = 'synced' THEN 'synced' ELSE 'pending' END
FROM public.invoices i
WHERE i.amount_paid > 0
  AND i.payment_status IN ('paid', 'partial')
  AND i.tenant_id IS NOT NULL;
