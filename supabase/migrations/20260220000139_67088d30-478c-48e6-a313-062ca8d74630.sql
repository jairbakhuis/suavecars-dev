
ALTER TABLE public.config_options DROP CONSTRAINT config_options_category_value_key;
ALTER TABLE public.config_options ADD CONSTRAINT config_options_category_value_tenant_key UNIQUE (category, value, tenant_id);
