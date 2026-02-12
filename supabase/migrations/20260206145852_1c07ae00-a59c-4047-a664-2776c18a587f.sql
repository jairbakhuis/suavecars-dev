-- Phase 1: Update RLS policies for single-tenant application
-- Remove tenant-based isolation, use simple admin-based access control

-- Drop all existing tenant-based policies and create new simplified ones

-- ============================================
-- VEHICLES
-- ============================================
DROP POLICY IF EXISTS "Public can view available vehicles" ON vehicles;
DROP POLICY IF EXISTS "Tenant members can manage vehicles" ON vehicles;

CREATE POLICY "Public can view vehicles" ON vehicles
FOR SELECT USING (status <> 'maintenance'::vehicle_status);

CREATE POLICY "Admins can manage vehicles" ON vehicles
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- CAR_MODELS
-- ============================================
DROP POLICY IF EXISTS "Public can view car models" ON car_models;
DROP POLICY IF EXISTS "Tenant members can manage car models" ON car_models;

CREATE POLICY "Public can view car models" ON car_models
FOR SELECT USING (true);

CREATE POLICY "Admins can manage car models" ON car_models
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- CAR_CATEGORIES
-- ============================================
DROP POLICY IF EXISTS "Public can view car categories" ON car_categories;
DROP POLICY IF EXISTS "Tenant members can manage car categories" ON car_categories;

CREATE POLICY "Public can view car categories" ON car_categories
FOR SELECT USING (is_active = true);

CREATE POLICY "Admins can manage car categories" ON car_categories
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- RESERVATIONS
-- ============================================
DROP POLICY IF EXISTS "Public can check vehicle availability" ON reservations;
DROP POLICY IF EXISTS "Public can create reservations with tenant" ON reservations;
DROP POLICY IF EXISTS "Tenant members can manage reservations" ON reservations;

CREATE POLICY "Public can view reservations for availability" ON reservations
FOR SELECT USING (status <> 'cancelled'::reservation_status);

CREATE POLICY "Public can create reservations" ON reservations
FOR INSERT WITH CHECK (true);

CREATE POLICY "Admins can manage reservations" ON reservations
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- RESERVATION_EXTRAS
-- ============================================
DROP POLICY IF EXISTS "Public can create reservation extras for valid reservation" ON reservation_extras;
DROP POLICY IF EXISTS "Tenant members can manage reservation extras" ON reservation_extras;

CREATE POLICY "Public can create reservation extras" ON reservation_extras
FOR INSERT WITH CHECK (true);

CREATE POLICY "Public can view reservation extras" ON reservation_extras
FOR SELECT USING (true);

CREATE POLICY "Admins can manage reservation extras" ON reservation_extras
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- CLIENTS
-- ============================================
DROP POLICY IF EXISTS "Public can insert clients with tenant" ON clients;
DROP POLICY IF EXISTS "Tenant members can manage clients" ON clients;

CREATE POLICY "Public can create clients" ON clients
FOR INSERT WITH CHECK (true);

CREATE POLICY "Admins can manage clients" ON clients
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- CONTRACTS
-- ============================================
DROP POLICY IF EXISTS "Public can create contracts with tenant" ON contracts;
DROP POLICY IF EXISTS "Tenant members can manage contracts" ON contracts;

CREATE POLICY "Public can create contracts" ON contracts
FOR INSERT WITH CHECK (true);

CREATE POLICY "Admins can manage contracts" ON contracts
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- INVOICES
-- ============================================
DROP POLICY IF EXISTS "Public can create invoices with tenant" ON invoices;
DROP POLICY IF EXISTS "Tenant members can manage invoices" ON invoices;

CREATE POLICY "Public can create invoices" ON invoices
FOR INSERT WITH CHECK (true);

CREATE POLICY "Admins can manage invoices" ON invoices
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- DAMAGE_REPORTS
-- ============================================
DROP POLICY IF EXISTS "Tenant members can manage damage reports" ON damage_reports;

CREATE POLICY "Admins can manage damage reports" ON damage_reports
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- PICKUP_LOCATIONS
-- ============================================
DROP POLICY IF EXISTS "Public can view locations" ON pickup_locations;
DROP POLICY IF EXISTS "Tenant members can manage pickup locations" ON pickup_locations;

CREATE POLICY "Public can view locations" ON pickup_locations
FOR SELECT USING (is_active = true);

CREATE POLICY "Admins can manage pickup locations" ON pickup_locations
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- RENTAL_EXTRAS
-- ============================================
DROP POLICY IF EXISTS "Public can view rental extras" ON rental_extras;
DROP POLICY IF EXISTS "Tenant members can manage rental extras" ON rental_extras;

CREATE POLICY "Public can view rental extras" ON rental_extras
FOR SELECT USING (is_active = true);

CREATE POLICY "Admins can manage rental extras" ON rental_extras
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- EXTRA_CATEGORIES
-- ============================================
DROP POLICY IF EXISTS "Tenant members can manage extra categories" ON extra_categories;

CREATE POLICY "Public can view extra categories" ON extra_categories
FOR SELECT USING (is_active = true);

CREATE POLICY "Admins can manage extra categories" ON extra_categories
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- BUSINESS_SETTINGS
-- ============================================
DROP POLICY IF EXISTS "Public can view business settings" ON business_settings;
DROP POLICY IF EXISTS "Tenant members can view their business settings" ON business_settings;
DROP POLICY IF EXISTS "Super admins or tenant members can insert business settings" ON business_settings;
DROP POLICY IF EXISTS "Super admins or tenant members can update business settings" ON business_settings;
DROP POLICY IF EXISTS "Super admins or tenant members can delete business settings" ON business_settings;

CREATE POLICY "Public can view business settings" ON business_settings
FOR SELECT USING (true);

CREATE POLICY "Admins can manage business settings" ON business_settings
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- CONFIG_OPTIONS
-- ============================================
DROP POLICY IF EXISTS "Tenant members can manage config options" ON config_options;

CREATE POLICY "Admins can manage config options" ON config_options
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- SEASONS
-- ============================================
DROP POLICY IF EXISTS "Public can view seasons" ON seasons;
DROP POLICY IF EXISTS "Tenant members can manage seasons" ON seasons;

CREATE POLICY "Public can view seasons" ON seasons
FOR SELECT USING (is_active = true);

CREATE POLICY "Admins can manage seasons" ON seasons
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- VEHICLE_MAINTENANCE
-- ============================================
DROP POLICY IF EXISTS "Tenant members can manage vehicle maintenance" ON vehicle_maintenance;

CREATE POLICY "Admins can manage vehicle maintenance" ON vehicle_maintenance
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- VEHICLE_INSURANCE
-- ============================================
DROP POLICY IF EXISTS "Tenant members can manage vehicle insurance" ON vehicle_insurance;

CREATE POLICY "Admins can manage vehicle insurance" ON vehicle_insurance
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- VEHICLE_ROAD_TAX
-- ============================================
DROP POLICY IF EXISTS "Tenant members can manage vehicle road tax" ON vehicle_road_tax;

CREATE POLICY "Admins can manage vehicle road tax" ON vehicle_road_tax
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- ============================================
-- VEHICLE_INSPECTIONS
-- ============================================
DROP POLICY IF EXISTS "Tenant members can manage vehicle inspections" ON vehicle_inspections;

CREATE POLICY "Admins can manage vehicle inspections" ON vehicle_inspections
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));