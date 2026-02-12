-- Add currency setting to business_settings
INSERT INTO public.business_settings (key, value, label, description)
VALUES ('currency', 'EUR', 'Currency', 'The currency used for all invoices and pricing')
ON CONFLICT (key) DO NOTHING;