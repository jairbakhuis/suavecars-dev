-- Add document locking fields to contracts table
ALTER TABLE public.contracts 
ADD COLUMN IF NOT EXISTS document_locked_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS pickup_document_url TEXT,
ADD COLUMN IF NOT EXISTS return_document_url TEXT;

-- Add comment for documentation
COMMENT ON COLUMN public.contracts.document_locked_at IS 'Timestamp when the initial reservation document was generated and locked';
COMMENT ON COLUMN public.contracts.pickup_document_url IS 'URL to the pickup inspection document PDF';
COMMENT ON COLUMN public.contracts.return_document_url IS 'URL to the return inspection document PDF';