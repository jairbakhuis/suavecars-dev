
-- Add new fuel level values to the enum
ALTER TYPE public.fuel_level ADD VALUE IF NOT EXISTS 'two_eighths';
ALTER TYPE public.fuel_level ADD VALUE IF NOT EXISTS 'three_eighths';
ALTER TYPE public.fuel_level ADD VALUE IF NOT EXISTS 'four_eighths';
ALTER TYPE public.fuel_level ADD VALUE IF NOT EXISTS 'five_eighths';
ALTER TYPE public.fuel_level ADD VALUE IF NOT EXISTS 'six_eighths';
ALTER TYPE public.fuel_level ADD VALUE IF NOT EXISTS 'seven_eighths';
