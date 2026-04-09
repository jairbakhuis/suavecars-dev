
CREATE TABLE public.quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  quote_number text NOT NULL,
  client_id uuid REFERENCES public.clients(id),
  vehicle_id uuid REFERENCES public.vehicles(id),
  status text NOT NULL DEFAULT 'draft',
  prospect_name text,
  prospect_email text,
  valid_until date,
  rental_start_date timestamptz,
  rental_end_date timestamptz,
  pickup_location text,
  dropoff_location text,
  daily_rate numeric,
  rental_days integer,
  extras jsonb DEFAULT '[]',
  discount_amount numeric DEFAULT 0,
  subtotal numeric,
  tax_amount numeric,
  total_amount numeric,
  notes text,
  sent_at timestamptz,
  sent_to_email text,
  accepted_at timestamptz,
  declined_at timestamptz,
  converted_reservation_id uuid REFERENCES public.reservations(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant staff can manage quotes"
  ON public.quotes FOR ALL
  TO authenticated
  USING (is_tenant_staff(auth.uid(), tenant_id))
  WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

CREATE POLICY "Public can view demo tenant quotes"
  ON public.quotes FOR SELECT
  TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001'::uuid);

CREATE INDEX idx_quotes_tenant_id ON public.quotes (tenant_id);
CREATE INDEX idx_quotes_client_id ON public.quotes (client_id);

CREATE TRIGGER update_quotes_updated_at
  BEFORE UPDATE ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
