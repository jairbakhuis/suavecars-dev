
-- ============================================
-- ROLES & PERMISSIONS SYSTEM
-- ============================================

-- 1. Create roles table
CREATE TABLE public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  display_name text NOT NULL,
  description text,
  is_system boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  UNIQUE (tenant_id, name)
);

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;

-- 2. Create permissions table
CREATE TABLE public.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  display_name text NOT NULL,
  description text,
  group_name text
);

ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;

-- 3. Create role_permissions join table
CREATE TABLE public.role_permissions (
  role_id uuid REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id uuid REFERENCES public.permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

-- 4. Create tenant_users table
CREATE TABLE public.tenant_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role_id uuid NOT NULL REFERENCES public.roles(id),
  invited_by uuid,
  invited_at timestamptz,
  joined_at timestamptz,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  UNIQUE (tenant_id, user_id)
);

ALTER TABLE public.tenant_users ENABLE ROW LEVEL SECURITY;

-- ============================================
-- RLS POLICIES
-- ============================================

-- roles
CREATE POLICY "Super admins can manage all roles" ON public.roles
  FOR ALL TO authenticated
  USING (is_super_admin(auth.uid()))
  WITH CHECK (is_super_admin(auth.uid()));

CREATE POLICY "Tenant members can view their roles" ON public.roles
  FOR SELECT TO authenticated
  USING (tenant_id IS NOT NULL AND user_has_tenant_access(tenant_id));

-- permissions (readable by all authenticated)
CREATE POLICY "Authenticated can view permissions" ON public.permissions
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Super admins can manage permissions" ON public.permissions
  FOR ALL TO authenticated
  USING (is_super_admin(auth.uid()))
  WITH CHECK (is_super_admin(auth.uid()));

-- role_permissions (readable by all authenticated)
CREATE POLICY "Authenticated can view role permissions" ON public.role_permissions
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Super admins can manage role permissions" ON public.role_permissions
  FOR ALL TO authenticated
  USING (is_super_admin(auth.uid()))
  WITH CHECK (is_super_admin(auth.uid()));

-- tenant_users
CREATE POLICY "Super admins can manage all tenant users" ON public.tenant_users
  FOR ALL TO authenticated
  USING (is_super_admin(auth.uid()))
  WITH CHECK (is_super_admin(auth.uid()));

CREATE POLICY "Tenant admins can manage their tenant users" ON public.tenant_users
  FOR ALL TO authenticated
  USING (user_has_tenant_access(tenant_id))
  WITH CHECK (user_has_tenant_access(tenant_id));

CREATE POLICY "Users can view own tenant user record" ON public.tenant_users
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- ============================================
-- SEED PERMISSIONS
-- ============================================

INSERT INTO public.permissions (key, display_name, group_name) VALUES
  ('bookings.view', 'View bookings', 'Bookings'),
  ('bookings.create', 'Create bookings', 'Bookings'),
  ('bookings.edit', 'Edit bookings', 'Bookings'),
  ('bookings.cancel', 'Cancel bookings', 'Bookings'),
  ('bookings.delete', 'Delete bookings', 'Bookings'),
  ('invoices.view', 'View invoices', 'Invoices'),
  ('invoices.edit_active', 'Edit active invoices', 'Invoices'),
  ('invoices.edit_completed', 'Edit completed invoices', 'Invoices'),
  ('invoices.void', 'Void invoices', 'Invoices'),
  ('invoices.download', 'Download invoices', 'Invoices'),
  ('vehicles.view', 'View vehicles', 'Vehicles'),
  ('vehicles.create', 'Create vehicles', 'Vehicles'),
  ('vehicles.edit', 'Edit vehicles', 'Vehicles'),
  ('vehicles.delete', 'Delete vehicles', 'Vehicles'),
  ('vehicles.change_status', 'Change vehicle status', 'Vehicles'),
  ('customers.view', 'View customers', 'Customers'),
  ('customers.create', 'Create customers', 'Customers'),
  ('customers.edit', 'Edit customers', 'Customers'),
  ('customers.delete', 'Delete customers', 'Customers'),
  ('customers.manage_exceptions', 'Manage customer exceptions', 'Customers'),
  ('coupons.view', 'View coupons', 'Coupons'),
  ('coupons.create', 'Create coupons', 'Coupons'),
  ('coupons.edit', 'Edit coupons', 'Coupons'),
  ('coupons.delete', 'Delete coupons', 'Coupons'),
  ('coupons.toggle_active', 'Toggle coupon active status', 'Coupons'),
  ('analytics.view', 'View analytics', 'Analytics'),
  ('settings.view', 'View settings', 'Settings'),
  ('settings.edit', 'Edit settings', 'Settings'),
  ('team.view', 'View team', 'Team'),
  ('team.invite', 'Invite team members', 'Team'),
  ('team.edit_roles', 'Edit team roles', 'Team'),
  ('team.remove', 'Remove team members', 'Team');

-- ============================================
-- HELPER FUNCTIONS
-- ============================================

CREATE OR REPLACE FUNCTION public.has_permission(_user_id uuid, _permission_key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'super_admin') THEN true
    ELSE EXISTS (
      SELECT 1
      FROM public.tenant_users tu
      JOIN public.role_permissions rp ON rp.role_id = tu.role_id
      JOIN public.permissions p ON p.id = rp.permission_id
      WHERE tu.user_id = _user_id
        AND tu.is_active = true
        AND p.key = _permission_key
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.get_user_role(_user_id uuid, _tenant_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'super_admin') THEN 'super_admin'
    ELSE (
      SELECT r.name
      FROM public.tenant_users tu
      JOIN public.roles r ON r.id = tu.role_id
      WHERE tu.user_id = _user_id
        AND tu.tenant_id = _tenant_id
        AND tu.is_active = true
      LIMIT 1
    )
  END;
$$;

-- ============================================
-- AUTO-SEED TRIGGER ON TENANT CREATION
-- ============================================

CREATE OR REPLACE FUNCTION public.seed_tenant_roles()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_role_id uuid;
  staff_role_id uuid;
  staff_excluded_keys text[] := ARRAY['invoices.edit_completed', 'invoices.void', 'team.edit_roles', 'team.remove'];
BEGIN
  -- Create Admin role for this tenant
  INSERT INTO public.roles (tenant_id, name, display_name, description, is_system)
  VALUES (NEW.id, 'admin', 'Admin', 'Full access to everything within the tenant account', true)
  RETURNING id INTO admin_role_id;

  -- Create Staff role for this tenant
  INSERT INTO public.roles (tenant_id, name, display_name, description, is_system)
  VALUES (NEW.id, 'staff', 'Staff', 'Full access except editing completed invoices and managing team roles', true)
  RETURNING id INTO staff_role_id;

  -- Assign all permissions to Admin
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT admin_role_id, p.id FROM public.permissions p;

  -- Assign restricted permissions to Staff
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT staff_role_id, p.id FROM public.permissions p
  WHERE p.key != ALL(staff_excluded_keys);

  -- Assign tenant owner as Admin
  INSERT INTO public.tenant_users (tenant_id, user_id, role_id, joined_at)
  VALUES (NEW.id, NEW.owner_user_id, admin_role_id, now())
  ON CONFLICT (tenant_id, user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_tenant_created_seed_roles
  AFTER INSERT ON public.tenants
  FOR EACH ROW
  EXECUTE FUNCTION public.seed_tenant_roles();

-- ============================================
-- BACKFILL EXISTING TENANTS
-- ============================================

DO $$
DECLARE
  t RECORD;
  admin_role_id uuid;
  staff_role_id uuid;
  staff_excluded_keys text[] := ARRAY['invoices.edit_completed', 'invoices.void', 'team.edit_roles', 'team.remove'];
BEGIN
  FOR t IN SELECT id, owner_user_id FROM public.tenants LOOP
    -- Skip if already has roles
    IF NOT EXISTS (SELECT 1 FROM public.roles WHERE tenant_id = t.id) THEN
      INSERT INTO public.roles (tenant_id, name, display_name, description, is_system)
      VALUES (t.id, 'admin', 'Admin', 'Full access to everything within the tenant account', true)
      RETURNING id INTO admin_role_id;

      INSERT INTO public.roles (tenant_id, name, display_name, description, is_system)
      VALUES (t.id, 'staff', 'Staff', 'Full access except editing completed invoices and managing team roles', true)
      RETURNING id INTO staff_role_id;

      -- Admin gets all permissions
      INSERT INTO public.role_permissions (role_id, permission_id)
      SELECT admin_role_id, p.id FROM public.permissions p;

      -- Staff gets restricted permissions
      INSERT INTO public.role_permissions (role_id, permission_id)
      SELECT staff_role_id, p.id FROM public.permissions p
      WHERE p.key != ALL(staff_excluded_keys);

      -- Owner as Admin
      INSERT INTO public.tenant_users (tenant_id, user_id, role_id, joined_at)
      VALUES (t.id, t.owner_user_id, admin_role_id, now())
      ON CONFLICT (tenant_id, user_id) DO NOTHING;

      -- Migrate existing tenant_memberships
      INSERT INTO public.tenant_users (tenant_id, user_id, role_id, joined_at)
      SELECT tm.tenant_id, tm.user_id,
        CASE WHEN tm.role = 'owner' THEN admin_role_id ELSE staff_role_id END,
        tm.created_at
      FROM public.tenant_memberships tm
      WHERE tm.tenant_id = t.id
        AND tm.user_id != t.owner_user_id
      ON CONFLICT (tenant_id, user_id) DO NOTHING;
    END IF;
  END LOOP;
END;
$$;
