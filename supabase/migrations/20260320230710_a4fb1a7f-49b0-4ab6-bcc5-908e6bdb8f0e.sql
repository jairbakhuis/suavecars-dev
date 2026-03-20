-- Allow anonymous SELECT on demo tenant data for the public demo environment
-- Demo tenant ID: a0000000-0000-0000-0000-000000000001

CREATE POLICY "Public can view demo tenant clients"
  ON public.clients FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001');

CREATE POLICY "Public can view demo tenant invoices"
  ON public.invoices FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001');

CREATE POLICY "Public can view demo tenant contracts"
  ON public.contracts FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001');

CREATE POLICY "Public can view demo tenant damage reports"
  ON public.damage_reports FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001');

CREATE POLICY "Public can view demo tenant maintenance"
  ON public.vehicle_maintenance FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001');

CREATE POLICY "Public can view demo tenant insurance"
  ON public.vehicle_insurance FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001');

CREATE POLICY "Public can view demo tenant road tax"
  ON public.vehicle_road_tax FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001');

CREATE POLICY "Public can view demo tenant periodic inspections"
  ON public.vehicle_periodic_inspections FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001');

CREATE POLICY "Public can view demo tenant coupons"
  ON public.coupons FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001');

CREATE POLICY "Public can view demo tenant email logs"
  ON public.email_send_logs FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001');

CREATE POLICY "Public can view demo tenant reminders"
  ON public.communication_reminders FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001');

CREATE POLICY "Public can view demo tenant customer exceptions"
  ON public.customer_exceptions FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001');

CREATE POLICY "Public can view demo tenant document snapshots"
  ON public.document_snapshots FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001');

CREATE POLICY "Public can view demo tenant risk dismissals"
  ON public.risk_flag_dismissals FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001');

CREATE POLICY "Public can view demo tenant onboarding"
  ON public.onboarding_progress FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001');