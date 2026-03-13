-- Add zoho_connected to tenants_public view
CREATE OR REPLACE VIEW public.tenants_public AS
SELECT id, name, slug, custom_domain, logo_url, primary_color, secondary_color, subscription_status, analytics_enabled, integrations_enabled, zoho_connected
FROM tenants;