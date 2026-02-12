-- Create subscription status enum
CREATE TYPE public.subscription_status AS ENUM ('active', 'trial', 'suspended', 'cancelled');

-- Create tenant role enum
CREATE TYPE public.tenant_role AS ENUM ('owner', 'admin', 'staff');

-- Create tenants table
CREATE TABLE public.tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    custom_domain TEXT UNIQUE,
    logo_url TEXT,
    primary_color TEXT DEFAULT '#3B82F6',
    secondary_color TEXT,
    owner_user_id UUID NOT NULL,
    subscription_status subscription_status NOT NULL DEFAULT 'trial',
    trial_ends_at TIMESTAMP WITH TIME ZONE DEFAULT (now() + interval '14 days'),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create tenant_memberships table (links users to tenants with roles)
CREATE TABLE public.tenant_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    role tenant_role NOT NULL DEFAULT 'staff',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE(tenant_id, user_id)
);

-- Enable RLS on new tables
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_memberships ENABLE ROW LEVEL SECURITY;

-- Add tenant_id to all existing tables
ALTER TABLE public.car_models ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.vehicles ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.reservations ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.clients ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.invoices ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.contracts ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.damage_reports ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.pickup_locations ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.rental_extras ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.seasons ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.vehicle_inspections ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.vehicle_insurance ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.vehicle_maintenance ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.vehicle_road_tax ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.car_categories ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.config_options ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.extra_categories ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.business_settings ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.authorized_admin_emails ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;

-- Create indexes for tenant_id columns for performance
CREATE INDEX idx_car_models_tenant ON public.car_models(tenant_id);
CREATE INDEX idx_vehicles_tenant ON public.vehicles(tenant_id);
CREATE INDEX idx_reservations_tenant ON public.reservations(tenant_id);
CREATE INDEX idx_clients_tenant ON public.clients(tenant_id);
CREATE INDEX idx_invoices_tenant ON public.invoices(tenant_id);
CREATE INDEX idx_contracts_tenant ON public.contracts(tenant_id);
CREATE INDEX idx_damage_reports_tenant ON public.damage_reports(tenant_id);
CREATE INDEX idx_pickup_locations_tenant ON public.pickup_locations(tenant_id);
CREATE INDEX idx_rental_extras_tenant ON public.rental_extras(tenant_id);
CREATE INDEX idx_seasons_tenant ON public.seasons(tenant_id);
CREATE INDEX idx_vehicle_inspections_tenant ON public.vehicle_inspections(tenant_id);
CREATE INDEX idx_vehicle_insurance_tenant ON public.vehicle_insurance(tenant_id);
CREATE INDEX idx_vehicle_maintenance_tenant ON public.vehicle_maintenance(tenant_id);
CREATE INDEX idx_vehicle_road_tax_tenant ON public.vehicle_road_tax(tenant_id);
CREATE INDEX idx_car_categories_tenant ON public.car_categories(tenant_id);
CREATE INDEX idx_config_options_tenant ON public.config_options(tenant_id);
CREATE INDEX idx_extra_categories_tenant ON public.extra_categories(tenant_id);
CREATE INDEX idx_business_settings_tenant ON public.business_settings(tenant_id);
CREATE INDEX idx_authorized_admin_emails_tenant ON public.authorized_admin_emails(tenant_id);
CREATE INDEX idx_tenants_slug ON public.tenants(slug);
CREATE INDEX idx_tenants_custom_domain ON public.tenants(custom_domain);
CREATE INDEX idx_tenant_memberships_user ON public.tenant_memberships(user_id);

-- Create security definer function to get user's current tenant from membership
CREATE OR REPLACE FUNCTION public.get_user_tenant_ids(_user_id UUID)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT tenant_id FROM public.tenant_memberships WHERE user_id = _user_id
$$;

-- Create function to check if user is member of a tenant
CREATE OR REPLACE FUNCTION public.is_tenant_member(_user_id UUID, _tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tenant_memberships 
    WHERE user_id = _user_id AND tenant_id = _tenant_id
  )
$$;

-- Create function to check tenant role
CREATE OR REPLACE FUNCTION public.has_tenant_role(_user_id UUID, _tenant_id UUID, _role tenant_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tenant_memberships 
    WHERE user_id = _user_id 
      AND tenant_id = _tenant_id 
      AND role = _role
  )
$$;

-- RLS Policies for tenants table
CREATE POLICY "Users can view tenants they belong to"
ON public.tenants FOR SELECT
USING (id IN (SELECT public.get_user_tenant_ids(auth.uid())));

CREATE POLICY "Owners can update their tenant"
ON public.tenants FOR UPDATE
USING (public.has_tenant_role(auth.uid(), id, 'owner'));

CREATE POLICY "Authenticated users can create tenants"
ON public.tenants FOR INSERT
TO authenticated
WITH CHECK (owner_user_id = auth.uid());

CREATE POLICY "Public can view tenants by slug or domain"
ON public.tenants FOR SELECT
TO anon
USING (true);

-- RLS Policies for tenant_memberships
CREATE POLICY "Users can view their own memberships"
ON public.tenant_memberships FOR SELECT
USING (user_id = auth.uid());

CREATE POLICY "Tenant owners can manage memberships"
ON public.tenant_memberships FOR ALL
USING (public.has_tenant_role(auth.uid(), tenant_id, 'owner'));

CREATE POLICY "Tenant admins can view memberships"
ON public.tenant_memberships FOR SELECT
USING (public.has_tenant_role(auth.uid(), tenant_id, 'admin'));

-- Update triggers for tenants
CREATE TRIGGER update_tenants_updated_at
BEFORE UPDATE ON public.tenants
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Function to create tenant membership when tenant is created
CREATE OR REPLACE FUNCTION public.create_owner_membership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.tenant_memberships (tenant_id, user_id, role)
  VALUES (NEW.id, NEW.owner_user_id, 'owner');
  RETURN NEW;
END;
$$;

CREATE TRIGGER create_owner_membership_trigger
AFTER INSERT ON public.tenants
FOR EACH ROW
EXECUTE FUNCTION public.create_owner_membership();