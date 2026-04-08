
-- Drop broken policies
DROP POLICY IF EXISTS "Tenant members can view client attachments" ON public.client_attachments;
DROP POLICY IF EXISTS "Tenant members can insert client attachments" ON public.client_attachments;
DROP POLICY IF EXISTS "Tenant members can delete client attachments" ON public.client_attachments;

-- Recreate using is_tenant_staff (tenant_id is text, cast needed)
CREATE POLICY "Tenant members can view client attachments"
ON public.client_attachments FOR SELECT TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id::uuid));

CREATE POLICY "Tenant members can insert client attachments"
ON public.client_attachments FOR INSERT TO authenticated
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id::uuid));

CREATE POLICY "Tenant members can delete client attachments"
ON public.client_attachments FOR DELETE TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id::uuid));

CREATE POLICY "Tenant members can update client attachments"
ON public.client_attachments FOR UPDATE TO authenticated
USING (is_tenant_staff(auth.uid(), tenant_id::uuid))
WITH CHECK (is_tenant_staff(auth.uid(), tenant_id::uuid));
