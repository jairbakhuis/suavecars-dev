-- Add ON DELETE CASCADE to all tenant_id foreign keys

-- tenant_memberships
ALTER TABLE public.tenant_memberships DROP CONSTRAINT IF EXISTS tenant_memberships_tenant_id_fkey;
ALTER TABLE public.tenant_memberships ADD CONSTRAINT tenant_memberships_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- authorized_admin_emails
ALTER TABLE public.authorized_admin_emails DROP CONSTRAINT IF EXISTS authorized_admin_emails_tenant_id_fkey;
ALTER TABLE public.authorized_admin_emails ADD CONSTRAINT authorized_admin_emails_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- business_settings
ALTER TABLE public.business_settings DROP CONSTRAINT IF EXISTS business_settings_tenant_id_fkey;
ALTER TABLE public.business_settings ADD CONSTRAINT business_settings_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- car_categories
ALTER TABLE public.car_categories DROP CONSTRAINT IF EXISTS car_categories_tenant_id_fkey;
ALTER TABLE public.car_categories ADD CONSTRAINT car_categories_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- car_models
ALTER TABLE public.car_models DROP CONSTRAINT IF EXISTS car_models_tenant_id_fkey;
ALTER TABLE public.car_models ADD CONSTRAINT car_models_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- clients
ALTER TABLE public.clients DROP CONSTRAINT IF EXISTS clients_tenant_id_fkey;
ALTER TABLE public.clients ADD CONSTRAINT clients_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- config_options
ALTER TABLE public.config_options DROP CONSTRAINT IF EXISTS config_options_tenant_id_fkey;
ALTER TABLE public.config_options ADD CONSTRAINT config_options_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- contracts
ALTER TABLE public.contracts DROP CONSTRAINT IF EXISTS contracts_tenant_id_fkey;
ALTER TABLE public.contracts ADD CONSTRAINT contracts_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- damage_reports
ALTER TABLE public.damage_reports DROP CONSTRAINT IF EXISTS damage_reports_tenant_id_fkey;
ALTER TABLE public.damage_reports ADD CONSTRAINT damage_reports_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- extra_categories
ALTER TABLE public.extra_categories DROP CONSTRAINT IF EXISTS extra_categories_tenant_id_fkey;
ALTER TABLE public.extra_categories ADD CONSTRAINT extra_categories_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- invoices
ALTER TABLE public.invoices DROP CONSTRAINT IF EXISTS invoices_tenant_id_fkey;
ALTER TABLE public.invoices ADD CONSTRAINT invoices_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- pickup_locations
ALTER TABLE public.pickup_locations DROP CONSTRAINT IF EXISTS pickup_locations_tenant_id_fkey;
ALTER TABLE public.pickup_locations ADD CONSTRAINT pickup_locations_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- platform_invoices
ALTER TABLE public.platform_invoices DROP CONSTRAINT IF EXISTS platform_invoices_tenant_id_fkey;
ALTER TABLE public.platform_invoices ADD CONSTRAINT platform_invoices_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- rental_extras
ALTER TABLE public.rental_extras DROP CONSTRAINT IF EXISTS rental_extras_tenant_id_fkey;
ALTER TABLE public.rental_extras ADD CONSTRAINT rental_extras_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- seasons
ALTER TABLE public.seasons DROP CONSTRAINT IF EXISTS seasons_tenant_id_fkey;
ALTER TABLE public.seasons ADD CONSTRAINT seasons_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- vehicle_inspections
ALTER TABLE public.vehicle_inspections DROP CONSTRAINT IF EXISTS vehicle_inspections_tenant_id_fkey;
ALTER TABLE public.vehicle_inspections ADD CONSTRAINT vehicle_inspections_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- vehicle_insurance
ALTER TABLE public.vehicle_insurance DROP CONSTRAINT IF EXISTS vehicle_insurance_tenant_id_fkey;
ALTER TABLE public.vehicle_insurance ADD CONSTRAINT vehicle_insurance_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- vehicle_maintenance
ALTER TABLE public.vehicle_maintenance DROP CONSTRAINT IF EXISTS vehicle_maintenance_tenant_id_fkey;
ALTER TABLE public.vehicle_maintenance ADD CONSTRAINT vehicle_maintenance_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- vehicle_road_tax
ALTER TABLE public.vehicle_road_tax DROP CONSTRAINT IF EXISTS vehicle_road_tax_tenant_id_fkey;
ALTER TABLE public.vehicle_road_tax ADD CONSTRAINT vehicle_road_tax_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

-- vehicles
ALTER TABLE public.vehicles DROP CONSTRAINT IF EXISTS vehicles_tenant_id_fkey;
ALTER TABLE public.vehicles ADD CONSTRAINT vehicles_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;