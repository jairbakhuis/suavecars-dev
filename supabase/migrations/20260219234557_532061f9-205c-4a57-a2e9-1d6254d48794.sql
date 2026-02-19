
-- Fix car_categories: drop restrictive policies and recreate as permissive
DROP POLICY IF EXISTS "Admins can manage car categories" ON public.car_categories;
DROP POLICY IF EXISTS "Public can view car categories" ON public.car_categories;

CREATE POLICY "Admins can manage car categories"
ON public.car_categories
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Public can view active car categories"
ON public.car_categories
FOR SELECT
TO anon, authenticated
USING (is_active = true);
