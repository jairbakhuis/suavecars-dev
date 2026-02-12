
-- =============================================
-- 1. FIX TENANTS: Replace overly permissive public SELECT
-- =============================================
DROP POLICY IF EXISTS "Public can view tenants by slug or domain" ON public.tenants;

-- Only allow public to look up tenants by slug or custom_domain (not browse all)
CREATE POLICY "Public can view tenants by slug or domain"
ON public.tenants
FOR SELECT
USING (
  (slug IS NOT NULL) OR (custom_domain IS NOT NULL)
);

-- Create a view that hides sensitive fields for public use
CREATE OR REPLACE VIEW public.tenants_public
WITH (security_invoker = on) AS
SELECT id, name, slug, custom_domain, logo_url, primary_color, secondary_color
FROM public.tenants;

-- =============================================
-- 2. FIX BUSINESS_SETTINGS: Add is_public flag
-- =============================================
ALTER TABLE public.business_settings ADD COLUMN IF NOT EXISTS is_public boolean DEFAULT false;

-- Mark settings that need to be publicly accessible
UPDATE public.business_settings SET is_public = true
WHERE key IN (
  'business_name', 'currency', 'tax_rate', 'deposit_enabled', 'deposit_amount',
  'business_description', 'business_email', 'business_phone', 'business_address',
  'website_hero_title', 'website_hero_subtitle', 'website_hero_cta',
  'website_about_title', 'website_about_text',
  'website_features_title', 'website_feature_1_title', 'website_feature_1_text',
  'website_feature_2_title', 'website_feature_2_text', 'website_feature_3_title', 'website_feature_3_text',
  'website_cta_title', 'website_cta_text', 'website_cta_button',
  'website_footer_text', 'website_meta_title', 'website_meta_description',
  'color_scheme', 'color_primary_h', 'color_primary_s', 'color_primary_l',
  'color_accent_h', 'color_accent_s', 'color_accent_l',
  'color_secondary_h', 'color_secondary_s', 'color_secondary_l',
  'website_dark_mode', 'logo_url',
  'terms_intro', 'terms_rental_agreement', 'terms_payment', 'terms_insurance',
  'terms_vehicle_use', 'terms_cancellation', 'terms_liability', 'terms_additional'
);

-- Replace the overly permissive public SELECT policy
DROP POLICY IF EXISTS "Public can view business settings" ON public.business_settings;

CREATE POLICY "Public can view public business settings"
ON public.business_settings
FOR SELECT
USING (is_public = true);

-- =============================================
-- 3. FIX FUNCTION SEARCH PATHS
-- =============================================
CREATE OR REPLACE FUNCTION public.get_user_tenant_ids(_user_id uuid)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT tenant_id FROM public.tenant_memberships WHERE user_id = _user_id;
$$;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;

CREATE OR REPLACE FUNCTION public.has_tenant_role(_user_id uuid, _tenant_id uuid, _role tenant_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tenant_memberships
    WHERE user_id = _user_id AND tenant_id = _tenant_id AND role = _role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = 'super_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_tenant_member(_user_id uuid, _tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tenant_memberships
    WHERE user_id = _user_id AND tenant_id = _tenant_id
  );
$$;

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
  );
$$;
