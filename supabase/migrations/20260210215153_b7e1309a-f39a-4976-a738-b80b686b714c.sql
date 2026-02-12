INSERT INTO public.business_settings (key, value, label, description, is_public)
VALUES ('modification_cutoff_hours', '24', 'Modification Cutoff (Hours)', 'How many hours before pickup a client can still modify or cancel their reservation', false)
ON CONFLICT DO NOTHING;