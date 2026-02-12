-- Add marker coordinate columns to damage_reports for diagram visualization
ALTER TABLE public.damage_reports 
ADD COLUMN marker_x numeric NULL,
ADD COLUMN marker_y numeric NULL;