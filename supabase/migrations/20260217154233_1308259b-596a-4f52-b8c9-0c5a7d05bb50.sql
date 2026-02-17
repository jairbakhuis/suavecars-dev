-- Fix: Allow public reservations with both 'pending' and 'confirmed' status
DROP POLICY IF EXISTS "Public can create reservations" ON public.reservations;

CREATE POLICY "Public can create reservations"
ON public.reservations
FOR INSERT
WITH CHECK (
  (status IN ('pending', 'confirmed'))
  AND start_date IS NOT NULL
  AND end_date IS NOT NULL
  AND end_date > start_date
  AND client_id IS NOT NULL
  AND vehicle_id IS NOT NULL
  AND daily_rate > 0
  AND total_amount > 0
);