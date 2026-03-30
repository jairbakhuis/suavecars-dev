
CREATE TABLE public.document_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL,
  tenant_id uuid NOT NULL,
  document_type text NOT NULL,
  generated_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  sent_to_email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.document_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant staff can manage document events"
  ON public.document_events FOR ALL TO authenticated
  USING (is_tenant_staff(auth.uid(), tenant_id))
  WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

CREATE POLICY "Public can view demo tenant document events"
  ON public.document_events FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001'::uuid);

CREATE INDEX idx_document_events_reservation ON public.document_events (reservation_id);
CREATE INDEX idx_document_events_tenant ON public.document_events (tenant_id);
