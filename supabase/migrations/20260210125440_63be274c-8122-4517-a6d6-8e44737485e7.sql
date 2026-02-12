
-- Add unique constraint on business_settings (tenant_id, key) for upsert support
ALTER TABLE public.business_settings ADD CONSTRAINT business_settings_tenant_id_key_unique UNIQUE (tenant_id, key);
