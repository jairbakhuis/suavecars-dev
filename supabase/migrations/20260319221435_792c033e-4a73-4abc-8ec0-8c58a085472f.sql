
-- Create document_snapshots table for PDF backup snapshots
CREATE TABLE public.document_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL,
  tenant_id uuid NOT NULL,
  snapshot_data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT document_snapshots_reservation_id_key UNIQUE (reservation_id)
);

ALTER TABLE public.document_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant staff can read snapshots"
  ON public.document_snapshots FOR SELECT
  TO authenticated
  USING (is_tenant_staff(auth.uid(), tenant_id));

CREATE POLICY "Tenant staff can insert snapshots"
  ON public.document_snapshots FOR INSERT
  TO authenticated
  WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

CREATE POLICY "Tenant staff can update snapshots"
  ON public.document_snapshots FOR UPDATE
  TO authenticated
  USING (is_tenant_staff(auth.uid(), tenant_id))
  WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

CREATE POLICY "Tenant staff can delete snapshots"
  ON public.document_snapshots FOR DELETE
  TO authenticated
  USING (is_tenant_staff(auth.uid(), tenant_id));

CREATE INDEX idx_document_snapshots_created_at ON public.document_snapshots (created_at);
