CREATE OR REPLACE VIEW public.tenants_public WITH (security_invoker = true) AS
SELECT
  id,
  name,
  slug,
  custom_domain,
  logo_url,
  primary_color,
  secondary_color,
  subscription_status,
  analytics_enabled,
  integrations_enabled,
  zoho_connected,
  setup_wizard_completed
FROM tenants;