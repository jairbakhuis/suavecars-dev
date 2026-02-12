-- Fix tenant data isolation - CRITICAL SECURITY UPDATE
-- Replace overly permissive policies with tenant-scoped ones

-- Helper: Check if user belongs to a tenant (for use in policies)
CREATE OR REPLACE FUNCTION public.user_has_tenant_access(_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tenant_memberships
    WHERE user_id = auth.uid() AND tenant_id = _tenant_id
  ) OR is_super_admin(auth.uid())
$$;

-- ==================== VEHICLES ====================
DROP POLICY IF EXISTS "Allow full access to vehicles" ON public.vehicles;

CREATE POLICY "Tenant members can manage vehicles"
ON public.vehicles FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== CAR_MODELS ====================
DROP POLICY IF EXISTS "Allow full access to car_models" ON public.car_models;

CREATE POLICY "Tenant members can manage car models"
ON public.car_models FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== CLIENTS ====================
DROP POLICY IF EXISTS "Allow full access to clients" ON public.clients;

CREATE POLICY "Tenant members can manage clients"
ON public.clients FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== RESERVATIONS ====================
DROP POLICY IF EXISTS "Allow full access to reservations" ON public.reservations;

CREATE POLICY "Tenant members can manage reservations"
ON public.reservations FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== CONTRACTS ====================
DROP POLICY IF EXISTS "Allow full access to contracts" ON public.contracts;

CREATE POLICY "Tenant members can manage contracts"
ON public.contracts FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== INVOICES ====================
DROP POLICY IF EXISTS "Allow full access to invoices" ON public.invoices;

CREATE POLICY "Tenant members can manage invoices"
ON public.invoices FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== DAMAGE_REPORTS ====================
DROP POLICY IF EXISTS "Allow full access to damage_reports" ON public.damage_reports;

CREATE POLICY "Tenant members can manage damage reports"
ON public.damage_reports FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== VEHICLE_INSPECTIONS ====================
DROP POLICY IF EXISTS "Allow full access to vehicle_inspections" ON public.vehicle_inspections;

CREATE POLICY "Tenant members can manage vehicle inspections"
ON public.vehicle_inspections FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== VEHICLE_INSURANCE ====================
DROP POLICY IF EXISTS "Allow full access to vehicle_insurance" ON public.vehicle_insurance;

CREATE POLICY "Tenant members can manage vehicle insurance"
ON public.vehicle_insurance FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== VEHICLE_MAINTENANCE ====================
DROP POLICY IF EXISTS "Allow full access to vehicle_maintenance" ON public.vehicle_maintenance;

CREATE POLICY "Tenant members can manage vehicle maintenance"
ON public.vehicle_maintenance FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== VEHICLE_ROAD_TAX ====================
DROP POLICY IF EXISTS "Allow full access to vehicle_road_tax" ON public.vehicle_road_tax;

CREATE POLICY "Tenant members can manage vehicle road tax"
ON public.vehicle_road_tax FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== BUSINESS_SETTINGS ====================
DROP POLICY IF EXISTS "Allow full access to business_settings" ON public.business_settings;

CREATE POLICY "Tenant members can manage business settings"
ON public.business_settings FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== CAR_CATEGORIES ====================
DROP POLICY IF EXISTS "Allow full access to car_categories" ON public.car_categories;

CREATE POLICY "Tenant members can manage car categories"
ON public.car_categories FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== CONFIG_OPTIONS ====================
DROP POLICY IF EXISTS "Allow full access to config_options" ON public.config_options;

CREATE POLICY "Tenant members can manage config options"
ON public.config_options FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== EXTRA_CATEGORIES ====================
DROP POLICY IF EXISTS "Allow full access to extra_categories" ON public.extra_categories;

CREATE POLICY "Tenant members can manage extra categories"
ON public.extra_categories FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== RENTAL_EXTRAS ====================
DROP POLICY IF EXISTS "Allow full access to rental_extras" ON public.rental_extras;

CREATE POLICY "Tenant members can manage rental extras"
ON public.rental_extras FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== SEASONS ====================
DROP POLICY IF EXISTS "Allow full access to seasons" ON public.seasons;

CREATE POLICY "Tenant members can manage seasons"
ON public.seasons FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== PICKUP_LOCATIONS ====================
DROP POLICY IF EXISTS "Allow full access to pickup_locations" ON public.pickup_locations;

CREATE POLICY "Tenant members can manage pickup locations"
ON public.pickup_locations FOR ALL TO authenticated
USING (user_has_tenant_access(tenant_id))
WITH CHECK (user_has_tenant_access(tenant_id));

-- ==================== RESERVATION_EXTRAS ====================
DROP POLICY IF EXISTS "Allow full access to reservation_extras" ON public.reservation_extras;

-- reservation_extras doesn't have tenant_id directly, need to join through reservation
CREATE POLICY "Tenant members can manage reservation extras"
ON public.reservation_extras FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.reservations r
    WHERE r.id = reservation_id
    AND user_has_tenant_access(r.tenant_id)
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.reservations r
    WHERE r.id = reservation_id
    AND user_has_tenant_access(r.tenant_id)
  )
);