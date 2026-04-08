
-- Make client_id nullable for sale invoices
ALTER TABLE public.invoices ALTER COLUMN client_id DROP NOT NULL;

-- Update the public insert policy to allow sale invoices without client_id
DROP POLICY IF EXISTS "Public can create invoices" ON public.invoices;
CREATE POLICY "Public can create invoices"
ON public.invoices FOR INSERT TO anon, authenticated
WITH CHECK (
  (
    reservation_id IS NOT NULL AND client_id IS NOT NULL AND
    invoice_number IS NOT NULL AND invoice_number <> '' AND
    subtotal >= 0 AND total_amount >= 0 AND payment_status = 'pending'
  )
  OR
  (
    invoice_type = 'sale' AND vehicle_id IS NOT NULL AND
    invoice_number IS NOT NULL AND invoice_number <> '' AND
    subtotal >= 0 AND total_amount >= 0
  )
);
