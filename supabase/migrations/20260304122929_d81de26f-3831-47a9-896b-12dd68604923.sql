
-- Fix 1: Remove anon access to authorized_admin_emails
DROP POLICY IF EXISTS "Anon can check email authorization" ON public.authorized_admin_emails;

-- Fix 2: Make driver-license-images bucket private
UPDATE storage.buckets SET public = false WHERE id = 'driver-license-images';
