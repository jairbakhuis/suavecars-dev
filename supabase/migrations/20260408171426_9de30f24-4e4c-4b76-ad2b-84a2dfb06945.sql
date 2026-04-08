
-- Make reservation_id nullable on invoices
ALTER TABLE public.invoices ALTER COLUMN reservation_id DROP NOT NULL;

-- Add vehicle_id column for sale invoices
ALTER TABLE public.invoices ADD COLUMN vehicle_id uuid;

-- Drop and recreate the public insert policy to allow sale invoices without reservation_id
DROP POLICY IF EXISTS "Public can create invoices" ON public.invoices;
CREATE POLICY "Public can create invoices"
ON public.invoices FOR INSERT
TO anon, authenticated
WITH CHECK (
  (
    -- Normal invoices require reservation_id
    (reservation_id IS NOT NULL AND client_id IS NOT NULL AND invoice_number IS NOT NULL AND invoice_number <> '' AND subtotal >= 0 AND total_amount >= 0 AND payment_status = 'pending'::payment_status)
  )
  OR
  (
    -- Sale invoices: no reservation needed, but vehicle_id required
    (invoice_type = 'sale' AND vehicle_id IS NOT NULL AND invoice_number IS NOT NULL AND invoice_number <> '' AND subtotal >= 0 AND total_amount >= 0)
  )
);

-- Update invoice_items public SELECT policy to also allow viewing sale invoice items
DROP POLICY IF EXISTS "Public can view invoice items" ON public.invoice_items;
CREATE POLICY "Public can view invoice items"
ON public.invoice_items FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM invoices i
    WHERE i.id = invoice_items.invoice_id
    AND (
      -- Rental invoices: check reservation status
      (i.reservation_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM reservations r
        WHERE r.id = i.reservation_id
        AND r.status IN ('pending', 'confirmed', 'active', 'completed')
      ))
      OR
      -- Sale invoices: always visible
      (i.invoice_type = 'sale' AND i.vehicle_id IS NOT NULL)
    )
  )
);
