-- Add invoice_type column to invoices table
ALTER TABLE public.invoices 
ADD COLUMN invoice_type text NOT NULL DEFAULT 'rental',
ADD COLUMN deposit_received numeric NULL DEFAULT 0,
ADD COLUMN deposit_applied numeric NULL DEFAULT 0;

-- Add deposit tracking columns to reservations table
ALTER TABLE public.reservations 
ADD COLUMN deposit_received boolean NOT NULL DEFAULT false,
ADD COLUMN deposit_received_at timestamp with time zone NULL;