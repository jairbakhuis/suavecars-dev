
ALTER TABLE public.pickup_locations
  ADD COLUMN opening_time text DEFAULT '08:00',
  ADD COLUMN closing_time text DEFAULT '17:00';
