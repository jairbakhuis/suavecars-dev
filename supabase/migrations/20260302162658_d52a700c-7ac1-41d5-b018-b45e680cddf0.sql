
ALTER TABLE public.pickup_locations
  ADD COLUMN is_self_pickup boolean NOT NULL DEFAULT false,
  ADD COLUMN self_pickup_addresses jsonb NOT NULL DEFAULT '[]'::jsonb;
