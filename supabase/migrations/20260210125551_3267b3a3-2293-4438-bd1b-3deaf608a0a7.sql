
-- 1. Tighten "Public can create clients" - require essential fields
DROP POLICY IF EXISTS "Public can create clients" ON public.clients;
CREATE POLICY "Public can create clients"
ON public.clients FOR INSERT
TO anon, authenticated
WITH CHECK (
  first_name IS NOT NULL AND first_name <> '' AND
  last_name IS NOT NULL AND last_name <> '' AND
  phone IS NOT NULL AND phone <> ''
);

-- 2. Tighten "Public can create reservations" - require valid references and dates
DROP POLICY IF EXISTS "Public can create reservations" ON public.reservations;
CREATE POLICY "Public can create reservations"
ON public.reservations FOR INSERT
TO anon, authenticated
WITH CHECK (
  status = 'pending' AND
  start_date IS NOT NULL AND
  end_date IS NOT NULL AND
  end_date > start_date AND
  client_id IS NOT NULL AND
  vehicle_id IS NOT NULL AND
  daily_rate > 0 AND
  total_amount > 0
);

-- 3. Tighten "Public can create contracts" - must reference a reservation
DROP POLICY IF EXISTS "Public can create contracts" ON public.contracts;
CREATE POLICY "Public can create contracts"
ON public.contracts FOR INSERT
TO anon, authenticated
WITH CHECK (
  reservation_id IS NOT NULL AND
  contract_number IS NOT NULL AND contract_number <> ''
);

-- 4. Tighten "Public can create invoices" - must reference valid reservation/client with valid amounts
DROP POLICY IF EXISTS "Public can create invoices" ON public.invoices;
CREATE POLICY "Public can create invoices"
ON public.invoices FOR INSERT
TO anon, authenticated
WITH CHECK (
  reservation_id IS NOT NULL AND
  client_id IS NOT NULL AND
  invoice_number IS NOT NULL AND invoice_number <> '' AND
  subtotal >= 0 AND
  total_amount >= 0 AND
  payment_status = 'pending'
);

-- 5. Tighten "Public can create reservation extras" - must reference valid reservation/extra
DROP POLICY IF EXISTS "Public can create reservation extras" ON public.reservation_extras;
CREATE POLICY "Public can create reservation extras"
ON public.reservation_extras FOR INSERT
TO anon, authenticated
WITH CHECK (
  reservation_id IS NOT NULL AND
  rental_extra_id IS NOT NULL AND
  quantity > 0 AND
  unit_price >= 0 AND
  total_price >= 0
);

-- 6. Tighten "Public can view reservation extras" - only for non-cancelled reservations
DROP POLICY IF EXISTS "Public can view reservation extras" ON public.reservation_extras;
CREATE POLICY "Public can view reservation extras"
ON public.reservation_extras FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.reservations r
    WHERE r.id = reservation_id
    AND r.status <> 'cancelled'
  )
);
