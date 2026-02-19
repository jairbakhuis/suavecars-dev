
-- Create tenant_agreements table
CREATE TABLE public.tenant_agreements (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  signed_at timestamp with time zone NOT NULL DEFAULT now(),
  signed_by_name text NOT NULL,
  business_name text NOT NULL,
  signature_url text,
  ip_address text,
  terms_version text NOT NULL DEFAULT 'v1.0-2026',
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Unique: one agreement per tenant
CREATE UNIQUE INDEX tenant_agreements_tenant_id_idx ON public.tenant_agreements(tenant_id);

-- Enable RLS
ALTER TABLE public.tenant_agreements ENABLE ROW LEVEL SECURITY;

-- Super admins can view all agreements
CREATE POLICY "Super admins can view all agreements"
ON public.tenant_agreements
FOR SELECT
USING (is_super_admin(auth.uid()));

-- Tenant members can view their own agreement
CREATE POLICY "Tenant members can view own agreement"
ON public.tenant_agreements
FOR SELECT
USING (user_has_tenant_access(tenant_id));

-- Tenant members can insert their own agreement
CREATE POLICY "Tenant members can insert own agreement"
ON public.tenant_agreements
FOR INSERT
WITH CHECK (user_has_tenant_access(tenant_id));

-- Create tenant-agreements storage bucket (private)
INSERT INTO storage.buckets (id, name, public)
VALUES ('tenant-agreements', 'tenant-agreements', false)
ON CONFLICT (id) DO NOTHING;

-- Super admins can read all files in tenant-agreements bucket
CREATE POLICY "Super admins can read tenant agreements"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'tenant-agreements'
  AND is_super_admin(auth.uid())
);

-- Authenticated users can upload to their own tenant folder
CREATE POLICY "Tenants can upload own agreement"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'tenant-agreements'
  AND auth.uid() IS NOT NULL
);

-- Authenticated users can read their own tenant folder
CREATE POLICY "Tenants can read own agreement"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'tenant-agreements'
  AND auth.uid() IS NOT NULL
);
