
-- =============================================
-- FIX 1: Cross-tenant data access
-- Create tenant-scoped access check function
-- =============================================
CREATE OR REPLACE FUNCTION public.is_tenant_staff(_user_id uuid, _tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin', 'super_admin'))
    OR
    EXISTS (SELECT 1 FROM public.tenant_memberships WHERE user_id = _user_id AND tenant_id = _tenant_id)
    OR
    EXISTS (SELECT 1 FROM public.tenant_users WHERE user_id = _user_id AND tenant_id = _tenant_id AND is_active = true);
$$;

-- Update all policies that use is_admin_or_tenant_member to use is_tenant_staff with tenant_id

-- damage_reports
DROP POLICY IF EXISTS "Admins can manage damage reports" ON public.damage_reports;
CREATE POLICY "Admins can manage damage reports" ON public.damage_reports
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- car_models
DROP POLICY IF EXISTS "Admins can manage car models" ON public.car_models;
CREATE POLICY "Admins can manage car models" ON public.car_models
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- email_send_logs
DROP POLICY IF EXISTS "Admins can manage email logs" ON public.email_send_logs;
CREATE POLICY "Admins can manage email logs" ON public.email_send_logs
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- seasons
DROP POLICY IF EXISTS "Admins can manage seasons" ON public.seasons;
CREATE POLICY "Admins can manage seasons" ON public.seasons
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- invoices
DROP POLICY IF EXISTS "Admins can manage invoices" ON public.invoices;
CREATE POLICY "Admins can manage invoices" ON public.invoices
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- rental_extras
DROP POLICY IF EXISTS "Admins can manage rental extras" ON public.rental_extras;
CREATE POLICY "Admins can manage rental extras" ON public.rental_extras
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- car_categories
DROP POLICY IF EXISTS "Admins can manage car categories" ON public.car_categories;
CREATE POLICY "Admins can manage car categories" ON public.car_categories
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- extra_categories
DROP POLICY IF EXISTS "Admins can manage extra categories" ON public.extra_categories;
CREATE POLICY "Admins can manage extra categories" ON public.extra_categories
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- pickup_locations
DROP POLICY IF EXISTS "Admins can manage pickup locations" ON public.pickup_locations;
CREATE POLICY "Admins can manage pickup locations" ON public.pickup_locations
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- business_settings
DROP POLICY IF EXISTS "Admins can manage business settings" ON public.business_settings;
CREATE POLICY "Admins can manage business settings" ON public.business_settings
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- vehicles
DROP POLICY IF EXISTS "Admins can manage vehicles" ON public.vehicles;
CREATE POLICY "Admins can manage vehicles" ON public.vehicles
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- reservations
DROP POLICY IF EXISTS "Admins can manage reservations" ON public.reservations;
CREATE POLICY "Admins can manage reservations" ON public.reservations
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- vehicle_insurance
DROP POLICY IF EXISTS "Admins can manage vehicle insurance" ON public.vehicle_insurance;
CREATE POLICY "Admins can manage vehicle insurance" ON public.vehicle_insurance
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- vehicle_maintenance
DROP POLICY IF EXISTS "Admins can manage vehicle maintenance" ON public.vehicle_maintenance;
CREATE POLICY "Admins can manage vehicle maintenance" ON public.vehicle_maintenance
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- vehicle_road_tax
DROP POLICY IF EXISTS "Admins can manage vehicle road tax" ON public.vehicle_road_tax;
CREATE POLICY "Admins can manage vehicle road tax" ON public.vehicle_road_tax
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- clients
DROP POLICY IF EXISTS "Admins can manage clients" ON public.clients;
CREATE POLICY "Admins can manage clients" ON public.clients
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- coupons
DROP POLICY IF EXISTS "Admins can manage coupons" ON public.coupons;
CREATE POLICY "Admins can manage coupons" ON public.coupons
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- customer_exceptions
DROP POLICY IF EXISTS "Admins can manage customer exceptions" ON public.customer_exceptions;
CREATE POLICY "Admins can manage customer exceptions" ON public.customer_exceptions
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- communication_reminders
DROP POLICY IF EXISTS "Admins can manage communication reminders" ON public.communication_reminders;
CREATE POLICY "Admins can manage communication reminders" ON public.communication_reminders
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- vehicle_periodic_inspections
DROP POLICY IF EXISTS "Admins can manage vehicle periodic inspections" ON public.vehicle_periodic_inspections;
CREATE POLICY "Admins can manage vehicle periodic inspections" ON public.vehicle_periodic_inspections
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- contracts
DROP POLICY IF EXISTS "Admins can manage contracts" ON public.contracts;
CREATE POLICY "Admins can manage contracts" ON public.contracts
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- authorized_admin_emails
DROP POLICY IF EXISTS "Admins can manage authorized emails" ON public.authorized_admin_emails;
CREATE POLICY "Admins can manage authorized emails" ON public.authorized_admin_emails
FOR ALL TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

-- reservation_extras (no tenant_id - join through reservations)
DROP POLICY IF EXISTS "Admins can manage reservation extras" ON public.reservation_extras;
CREATE POLICY "Admins can manage reservation extras" ON public.reservation_extras
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.reservations r
    WHERE r.id = reservation_extras.reservation_id
    AND is_tenant_staff(auth.uid(), r.tenant_id)
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.reservations r
    WHERE r.id = reservation_extras.reservation_id
    AND is_tenant_staff(auth.uid(), r.tenant_id)
  )
);

-- reminder_logs (no tenant_id - join through communication_reminders)
DROP POLICY IF EXISTS "Admins can manage reminder logs" ON public.reminder_logs;
CREATE POLICY "Admins can manage reminder logs" ON public.reminder_logs
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.communication_reminders cr
    WHERE cr.id = reminder_logs.reminder_id
    AND is_tenant_staff(auth.uid(), cr.tenant_id)
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.communication_reminders cr
    WHERE cr.id = reminder_logs.reminder_id
    AND is_tenant_staff(auth.uid(), cr.tenant_id)
  )
);

-- =============================================
-- FIX 2: Tenants table public exposure
-- Update tenants_public view with needed columns, remove open public policy
-- =============================================
DROP VIEW IF EXISTS public.tenants_public;
CREATE VIEW public.tenants_public AS
SELECT
  id,
  name,
  slug,
  custom_domain,
  logo_url,
  primary_color,
  secondary_color,
  subscription_status,
  analytics_enabled
FROM public.tenants;

-- Remove the overly permissive public SELECT policy on tenants
DROP POLICY IF EXISTS "Anyone can view public tenant info" ON public.tenants;

-- Add a restricted public policy that allows reading only non-sensitive columns
-- Since RLS can't restrict columns, we rely on the view for public access
-- But authenticated tenant members still need direct access for admin operations
CREATE POLICY "Tenant members can view own tenant" ON public.tenants
FOR SELECT TO authenticated
USING (
  is_super_admin(auth.uid())
  OR user_has_tenant_access(id)
  OR EXISTS (SELECT 1 FROM public.tenant_users WHERE user_id = auth.uid() AND tenant_id = tenants.id AND is_active = true)
);

-- =============================================
-- FIX 3: Vehicles public exposure
-- Remove public SELECT on vehicles table (code uses vehicles_public view)
-- =============================================
DROP POLICY IF EXISTS "Public can view vehicles" ON public.vehicles;

-- =============================================
-- FIX 4: Reservations public exposure
-- Replace open public SELECT with a minimal availability view
-- =============================================

-- Create minimal availability view
CREATE OR REPLACE VIEW public.reservations_availability AS
SELECT
  id,
  vehicle_id,
  start_date,
  end_date,
  status,
  tenant_id
FROM public.reservations
WHERE status NOT IN ('cancelled');

-- Remove overly permissive public SELECT
DROP POLICY IF EXISTS "Public can view reservations for availability" ON public.reservations;

-- =============================================
-- FIX 5: Clients public exposure
-- Remove open public SELECT and permissive UPDATE policies
-- Create RPC functions for checkout operations
-- =============================================

-- Remove the open public lookup policy
DROP POLICY IF EXISTS "Public can lookup clients" ON public.clients;

-- Remove the overly permissive public UPDATE policy
DROP POLICY IF EXISTS "Public can update client license image" ON public.clients;

-- Create secure RPC for client lookup during checkout (returns only ID)
CREATE OR REPLACE FUNCTION public.lookup_client_id(_email text, _tenant_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.clients
  WHERE lower(email) = lower(_email) AND tenant_id = _tenant_id
  LIMIT 1;
$$;

-- Create secure RPC for updating client during public checkout
CREATE OR REPLACE FUNCTION public.public_update_client_booking(
  _client_id uuid,
  _tenant_id uuid,
  _first_name text,
  _last_name text,
  _phone text,
  _address text DEFAULT NULL,
  _city text DEFAULT NULL,
  _country text DEFAULT NULL,
  _communication_preference text DEFAULT 'email',
  _driver_license_number text DEFAULT NULL,
  _driver_license_expiry text DEFAULT NULL,
  _driver_license_image_url text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Validate inputs
  IF _first_name IS NULL OR _first_name = '' THEN
    RAISE EXCEPTION 'first_name is required';
  END IF;
  IF _last_name IS NULL OR _last_name = '' THEN
    RAISE EXCEPTION 'last_name is required';
  END IF;
  IF _phone IS NULL OR _phone = '' THEN
    RAISE EXCEPTION 'phone is required';
  END IF;

  UPDATE public.clients SET
    first_name = _first_name,
    last_name = _last_name,
    phone = _phone,
    address = _address,
    city = _city,
    country = _country,
    communication_preference = COALESCE(_communication_preference, 'email'),
    driver_license_number = COALESCE(NULLIF(_driver_license_number, ''), driver_license_number),
    driver_license_expiry = CASE
      WHEN _driver_license_expiry IS NOT NULL AND _driver_license_expiry != '' THEN _driver_license_expiry::date
      ELSE driver_license_expiry
    END,
    driver_license_image_url = COALESCE(NULLIF(_driver_license_image_url, ''), driver_license_image_url),
    updated_at = now()
  WHERE id = _client_id AND tenant_id = _tenant_id;
END;
$$;
