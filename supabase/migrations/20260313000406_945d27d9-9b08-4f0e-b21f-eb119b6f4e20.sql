ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS integrations_enabled boolean NOT NULL DEFAULT false;

UPDATE public.tenants SET integrations_enabled = true WHERE slug = 'demo-saas';

CREATE OR REPLACE VIEW public.tenants_public AS
SELECT id, name, slug, custom_domain, logo_url, primary_color, secondary_color, subscription_status, analytics_enabled, integrations_enabled
FROM public.tenants;