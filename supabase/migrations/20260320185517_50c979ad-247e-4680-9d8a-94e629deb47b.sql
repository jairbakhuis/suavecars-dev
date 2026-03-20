
-- Create invoice_items table
CREATE TABLE public.invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL,
  description text NOT NULL,
  quantity numeric NOT NULL DEFAULT 1,
  unit_amount numeric NOT NULL,
  total_amount numeric NOT NULL,
  line_type text NOT NULL DEFAULT 'other',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant staff can manage invoice items"
  ON public.invoice_items FOR ALL
  TO authenticated
  USING (is_tenant_staff(auth.uid(), tenant_id))
  WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- Allow anonymous/public insert for invoice items created during public booking
CREATE POLICY "Public can create invoice items"
  ON public.invoice_items FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    invoice_id IS NOT NULL
    AND tenant_id IS NOT NULL
    AND description IS NOT NULL
    AND description <> ''
  );

-- Allow public to read invoice items for their reservations
CREATE POLICY "Public can view invoice items"
  ON public.invoice_items FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.invoices i
      JOIN public.reservations r ON r.id = i.reservation_id
      WHERE i.id = invoice_items.invoice_id
        AND r.status IN ('pending', 'confirmed', 'active', 'completed')
    )
  );

CREATE INDEX idx_invoice_items_invoice_id ON public.invoice_items (invoice_id);
CREATE INDEX idx_invoice_items_tenant_id ON public.invoice_items (tenant_id);
