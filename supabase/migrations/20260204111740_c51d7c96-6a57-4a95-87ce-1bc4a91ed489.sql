-- Add amount_paid column to track partial payments
ALTER TABLE public.invoices 
ADD COLUMN amount_paid numeric DEFAULT 0;