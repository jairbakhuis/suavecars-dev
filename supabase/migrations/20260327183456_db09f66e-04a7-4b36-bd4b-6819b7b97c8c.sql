
CREATE TABLE public.organisation_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL,
  role text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT organisation_clients_unique UNIQUE (organisation_id, client_id)
);
ALTER TABLE public.organisation_clients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant staff can manage organisation clients"
  ON public.organisation_clients FOR ALL TO authenticated
  USING (is_tenant_staff(auth.uid(), tenant_id))
  WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

CREATE POLICY "Public can view demo tenant org clients"
  ON public.organisation_clients FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001'::uuid);
