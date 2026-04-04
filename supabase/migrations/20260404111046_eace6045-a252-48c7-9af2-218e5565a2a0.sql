
-- Create client_attachments table
CREATE TABLE public.client_attachments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_type TEXT,
  file_size BIGINT,
  category TEXT NOT NULL DEFAULT 'other',
  notes TEXT,
  uploaded_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Index for fast lookups
CREATE INDEX idx_client_attachments_client ON public.client_attachments(client_id);
CREATE INDEX idx_client_attachments_tenant ON public.client_attachments(tenant_id);

-- Enable RLS
ALTER TABLE public.client_attachments ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Tenant members can view client attachments"
  ON public.client_attachments FOR SELECT TO authenticated
  USING (tenant_id IN (
    SELECT tenant_id::text FROM public.authorized_admin_emails
    WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid())
  ));

CREATE POLICY "Tenant members can insert client attachments"
  ON public.client_attachments FOR INSERT TO authenticated
  WITH CHECK (tenant_id IN (
    SELECT tenant_id::text FROM public.authorized_admin_emails
    WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid())
  ));

CREATE POLICY "Tenant members can delete client attachments"
  ON public.client_attachments FOR DELETE TO authenticated
  USING (tenant_id IN (
    SELECT tenant_id::text FROM public.authorized_admin_emails
    WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid())
  ));

-- Create storage bucket
INSERT INTO storage.buckets (id, name, public) VALUES ('client-attachments', 'client-attachments', false);

-- Storage policies
CREATE POLICY "Authenticated users can upload client attachments"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'client-attachments');

CREATE POLICY "Authenticated users can view client attachments"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'client-attachments');

CREATE POLICY "Authenticated users can delete client attachments"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'client-attachments');
