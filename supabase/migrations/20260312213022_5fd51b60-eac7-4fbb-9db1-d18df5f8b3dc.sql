CREATE TABLE public.risk_flag_dismissals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  dismissed_by uuid NOT NULL,
  dismissed_at timestamptz NOT NULL DEFAULT now(),
  risk_level text NOT NULL,
  reasons text[] NOT NULL DEFAULT '{}'
);
ALTER TABLE public.risk_flag_dismissals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tenant staff can manage dismissals"
  ON public.risk_flag_dismissals FOR ALL TO authenticated
  USING (is_tenant_staff(auth.uid(), tenant_id))
  WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));
CREATE INDEX idx_risk_dismissals_reservation ON public.risk_flag_dismissals(reservation_id);