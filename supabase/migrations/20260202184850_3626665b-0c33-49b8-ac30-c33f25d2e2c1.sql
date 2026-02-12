-- Add column to store signed contract document URL
ALTER TABLE public.contracts
ADD COLUMN signed_document_url text;