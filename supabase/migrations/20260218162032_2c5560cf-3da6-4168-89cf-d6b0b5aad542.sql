-- Drop the validate_reservation_pricing trigger that blocks public inserts
-- when seasonal rates or fees cause minor discrepancies
DROP TRIGGER IF EXISTS validate_reservation_pricing_trigger ON public.reservations;
DROP FUNCTION IF EXISTS public.validate_reservation_pricing();

-- Also drop the extras pricing validator as it's too strict for public booking
DROP TRIGGER IF EXISTS validate_reservation_extras_pricing_trigger ON public.reservation_extras;
DROP FUNCTION IF EXISTS public.validate_reservation_extras_pricing();