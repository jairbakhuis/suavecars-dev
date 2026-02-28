
-- Add ON DELETE CASCADE to contracts
ALTER TABLE public.contracts DROP CONSTRAINT contracts_reservation_id_fkey;
ALTER TABLE public.contracts ADD CONSTRAINT contracts_reservation_id_fkey
  FOREIGN KEY (reservation_id) REFERENCES public.reservations(id) ON DELETE CASCADE;

-- Add ON DELETE CASCADE to damage_reports
ALTER TABLE public.damage_reports DROP CONSTRAINT damage_reports_reservation_id_fkey;
ALTER TABLE public.damage_reports ADD CONSTRAINT damage_reports_reservation_id_fkey
  FOREIGN KEY (reservation_id) REFERENCES public.reservations(id) ON DELETE CASCADE;

-- Add ON DELETE CASCADE to invoices
ALTER TABLE public.invoices DROP CONSTRAINT invoices_reservation_id_fkey;
ALTER TABLE public.invoices ADD CONSTRAINT invoices_reservation_id_fkey
  FOREIGN KEY (reservation_id) REFERENCES public.reservations(id) ON DELETE CASCADE;
