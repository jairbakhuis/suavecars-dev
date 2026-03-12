
-- Add Zoho integration columns to tenants
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS zoho_access_token text,
  ADD COLUMN IF NOT EXISTS zoho_refresh_token text,
  ADD COLUMN IF NOT EXISTS zoho_token_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS zoho_organization_id text,
  ADD COLUMN IF NOT EXISTS zoho_connected boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS zoho_connected_at timestamptz,
  ADD COLUMN IF NOT EXISTS zoho_last_sync_at timestamptz,
  ADD COLUMN IF NOT EXISTS zoho_region text DEFAULT 'com';

-- Add Zoho sync columns to invoices
CREATE TYPE public.zoho_sync_status AS ENUM ('pending', 'synced', 'failed', 'not_connected');

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS zoho_invoice_id text,
  ADD COLUMN IF NOT EXISTS zoho_sync_status public.zoho_sync_status NOT NULL DEFAULT 'not_connected',
  ADD COLUMN IF NOT EXISTS zoho_sync_error text,
  ADD COLUMN IF NOT EXISTS zoho_synced_at timestamptz;

-- Add Zoho contact ID to clients
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS zoho_contact_id text;
