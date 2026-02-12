-- First, drop the existing unique constraint on key alone
ALTER TABLE public.business_settings DROP CONSTRAINT IF EXISTS business_settings_key_key;

-- Create a new unique constraint on key + tenant_id for proper multi-tenant isolation
CREATE UNIQUE INDEX business_settings_key_tenant_unique ON public.business_settings (key, tenant_id);

-- Add a partial unique constraint for null tenant_id (if needed for global settings)
CREATE UNIQUE INDEX business_settings_key_null_tenant_unique ON public.business_settings (key) WHERE tenant_id IS NULL;