
-- Helper function: checks if current user has admin-level access (via legacy user_roles OR new tenant_users)
CREATE OR REPLACE FUNCTION public.is_admin_or_tenant_member(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = 'public'
AS $$
  SELECT
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin', 'super_admin'))
    OR
    EXISTS (SELECT 1 FROM public.tenant_users WHERE user_id = _user_id AND is_active = true);
$$;

-- Update ALL "Admins can manage X" policies to also allow tenant_users (staff) access
-- We drop and recreate each policy

-- damage_reports
DROP POLICY IF EXISTS "Admins can manage damage reports" ON public.damage_reports;
CREATE POLICY "Admins can manage damage reports" ON public.damage_reports
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- car_models
DROP POLICY IF EXISTS "Admins can manage car models" ON public.car_models;
CREATE POLICY "Admins can manage car models" ON public.car_models
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- email_send_logs
DROP POLICY IF EXISTS "Admins can manage email logs" ON public.email_send_logs;
CREATE POLICY "Admins can manage email logs" ON public.email_send_logs
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- extra_categories
DROP POLICY IF EXISTS "Admins can manage extra categories" ON public.extra_categories;
CREATE POLICY "Admins can manage extra categories" ON public.extra_categories
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- seasons
DROP POLICY IF EXISTS "Admins can manage seasons" ON public.seasons;
CREATE POLICY "Admins can manage seasons" ON public.seasons
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- invoices
DROP POLICY IF EXISTS "Admins can manage invoices" ON public.invoices;
CREATE POLICY "Admins can manage invoices" ON public.invoices
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- reservation_extras
DROP POLICY IF EXISTS "Admins can manage reservation extras" ON public.reservation_extras;
CREATE POLICY "Admins can manage reservation extras" ON public.reservation_extras
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- reminder_logs
DROP POLICY IF EXISTS "Admins can manage reminder logs" ON public.reminder_logs;
CREATE POLICY "Admins can manage reminder logs" ON public.reminder_logs
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- rental_extras
DROP POLICY IF EXISTS "Admins can manage rental extras" ON public.rental_extras;
CREATE POLICY "Admins can manage rental extras" ON public.rental_extras
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- pickup_locations
DROP POLICY IF EXISTS "Admins can manage pickup locations" ON public.pickup_locations;
CREATE POLICY "Admins can manage pickup locations" ON public.pickup_locations
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- business_settings
DROP POLICY IF EXISTS "Admins can manage business settings" ON public.business_settings;
CREATE POLICY "Admins can manage business settings" ON public.business_settings
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- vehicles
DROP POLICY IF EXISTS "Admins can manage vehicles" ON public.vehicles;
CREATE POLICY "Admins can manage vehicles" ON public.vehicles
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- vehicle_insurance
DROP POLICY IF EXISTS "Admins can manage vehicle insurance" ON public.vehicle_insurance;
CREATE POLICY "Admins can manage vehicle insurance" ON public.vehicle_insurance
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- vehicle_periodic_inspections
DROP POLICY IF EXISTS "Admins can manage vehicle periodic inspections" ON public.vehicle_periodic_inspections;
CREATE POLICY "Admins can manage vehicle periodic inspections" ON public.vehicle_periodic_inspections
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- vehicle_road_tax
DROP POLICY IF EXISTS "Admins can manage vehicle road tax" ON public.vehicle_road_tax;
CREATE POLICY "Admins can manage vehicle road tax" ON public.vehicle_road_tax
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- vehicle_maintenance
DROP POLICY IF EXISTS "Admins can manage vehicle maintenance" ON public.vehicle_maintenance;
CREATE POLICY "Admins can manage vehicle maintenance" ON public.vehicle_maintenance
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- coupons
DROP POLICY IF EXISTS "Admins can manage coupons" ON public.coupons;
CREATE POLICY "Admins can manage coupons" ON public.coupons
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- car_categories
DROP POLICY IF EXISTS "Admins can manage car categories" ON public.car_categories;
CREATE POLICY "Admins can manage car categories" ON public.car_categories
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- reservations
DROP POLICY IF EXISTS "Admins can manage reservations" ON public.reservations;
CREATE POLICY "Admins can manage reservations" ON public.reservations
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- communication_reminders
DROP POLICY IF EXISTS "Admins can manage communication reminders" ON public.communication_reminders;
CREATE POLICY "Admins can manage communication reminders" ON public.communication_reminders
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- clients
DROP POLICY IF EXISTS "Admins can manage clients" ON public.clients;
CREATE POLICY "Admins can manage clients" ON public.clients
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- customer_exceptions
DROP POLICY IF EXISTS "Admins can manage customer exceptions" ON public.customer_exceptions;
CREATE POLICY "Admins can manage customer exceptions" ON public.customer_exceptions
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- authorized_admin_emails - keep original policies but also add tenant_users check
DROP POLICY IF EXISTS "Admins can manage authorized emails" ON public.authorized_admin_emails;
CREATE POLICY "Admins can manage authorized emails" ON public.authorized_admin_emails
  FOR ALL TO authenticated
  USING (is_admin_or_tenant_member(auth.uid()))
  WITH CHECK (is_admin_or_tenant_member(auth.uid()));

-- contracts (if exists)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Admins can manage contracts' AND tablename = 'contracts') THEN
    EXECUTE 'DROP POLICY "Admins can manage contracts" ON public.contracts';
  END IF;
END $$;

-- Also update ProtectedRoute check: make tenant_users grant tenant_memberships-like access
-- Add tenant_memberships for users who are in tenant_users but not yet in tenant_memberships
-- This is handled at the application level via use-auth hook
