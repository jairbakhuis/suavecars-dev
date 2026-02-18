
-- Add billing_currency to tenants table
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS billing_currency TEXT NOT NULL DEFAULT 'USD';

-- Add currency to platform_invoices table
ALTER TABLE public.platform_invoices ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'USD';

-- Create tenant_vehicle_snapshots table for peak vehicle tracking
CREATE TABLE IF NOT EXISTS public.tenant_vehicle_snapshots (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  snapshot_date DATE NOT NULL,
  vehicle_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(tenant_id, snapshot_date)
);

-- Enable RLS on tenant_vehicle_snapshots
ALTER TABLE public.tenant_vehicle_snapshots ENABLE ROW LEVEL SECURITY;

-- Super admins can manage snapshots
CREATE POLICY "Super admins can manage vehicle snapshots"
ON public.tenant_vehicle_snapshots
FOR ALL
USING (is_super_admin(auth.uid()))
WITH CHECK (is_super_admin(auth.uid()));

-- Enable pg_cron and pg_net extensions
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
