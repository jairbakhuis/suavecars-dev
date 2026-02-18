-- Add public SELECT policy to config_options so public site can show icons for transmission/fuel type
CREATE POLICY "Public can view config options"
  ON public.config_options
  FOR SELECT
  USING (is_active = true);