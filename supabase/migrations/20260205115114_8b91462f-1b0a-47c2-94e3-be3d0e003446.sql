-- Insert new business_settings keys for AI-powered website builder
INSERT INTO public.business_settings (key, value, label, description) VALUES
  ('business_description', '', 'Business Description', 'Description of your car rental business for AI content generation'),
  ('ai_generated_features', '[]', 'AI Generated Features', 'JSON array of AI-generated feature cards'),
  ('ai_generated_tagline', '', 'AI Generated Tagline', 'AI-generated hero tagline'),
  ('selected_color_scheme', 'ocean_blue', 'Color Scheme', 'Selected website color scheme'),
  ('custom_colors', '{"primary":{"h":217,"s":91,"l":60},"accent":{"h":217,"s":91,"l":60},"secondary":{"h":210,"s":40,"l":96}}', 'Custom Colors', 'Custom color palette in HSL format')
ON CONFLICT (key) DO NOTHING;