
-- Drop the overly permissive UPDATE policy - public users should not update any client record
-- Admins still have full access via the "Admins can manage clients" ALL policy
DROP POLICY IF EXISTS "Public can update client license info" ON public.clients;
