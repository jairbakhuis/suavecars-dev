-- Section 1: Fleet asset management columns on vehicles
ALTER TABLE public.vehicles
  ADD COLUMN IF NOT EXISTS purchase_price numeric,
  ADD COLUMN IF NOT EXISTS purchase_date date,
  ADD COLUMN IF NOT EXISTS residual_value numeric,
  ADD COLUMN IF NOT EXISTS depreciation_years integer,
  ADD COLUMN IF NOT EXISTS planned_sell_date date,
  ADD COLUMN IF NOT EXISTS sell_threshold_mileage integer,
  ADD COLUMN IF NOT EXISTS sell_threshold_maintenance_pct numeric,
  ADD COLUMN IF NOT EXISTS sell_recommended boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sell_recommended_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS sell_recommended_reasons jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_vehicles_sell_recommended
  ON public.vehicles (tenant_id, sell_recommended)
  WHERE sell_recommended = true;