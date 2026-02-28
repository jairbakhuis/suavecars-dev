
-- Copy existing contract_template values to website_terms for all tenants
-- Also create a website_terms_source setting to track sync preference (defaults to 'contract')
INSERT INTO public.business_settings (key, value, tenant_id, is_public, label, description)
SELECT 
  'website_terms',
  bs.value,
  bs.tenant_id,
  true,
  'Website Terms & Conditions',
  'Terms and conditions displayed on the public website'
FROM public.business_settings bs
WHERE bs.key = 'contract_template'
ON CONFLICT DO NOTHING;

INSERT INTO public.business_settings (key, value, tenant_id, is_public, label, description)
SELECT 
  'website_terms_source',
  'contract',
  bs.tenant_id,
  false,
  'Website Terms Source',
  'Whether website terms sync from contract template or are custom'
FROM public.business_settings bs
WHERE bs.key = 'contract_template'
ON CONFLICT DO NOTHING;
