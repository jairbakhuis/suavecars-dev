
-- Create coupons table
CREATE TABLE public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  code text NOT NULL,
  description text,
  discount_type text NOT NULL CHECK (discount_type IN ('percentage', 'fixed', 'conditional')),
  discount_value numeric(10,2) NOT NULL,
  max_discount_cap numeric(10,2),
  condition_threshold numeric(10,2),
  condition_discount_type text CHECK (condition_discount_type IN ('percentage', 'fixed')),
  condition_discount_value numeric(10,2),
  usage_limit_type text NOT NULL CHECK (usage_limit_type IN ('single', 'limited', 'unlimited')),
  usage_limit integer,
  usage_count integer NOT NULL DEFAULT 0,
  valid_from date,
  valid_until date,
  min_rental_days integer,
  min_order_value numeric(10,2),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT coupons_tenant_code_unique UNIQUE (tenant_id, code),
  CONSTRAINT coupons_usage_count_non_negative CHECK (usage_count >= 0),
  CONSTRAINT coupons_limited_usage_limit CHECK (
    usage_limit_type != 'limited' OR (usage_limit IS NOT NULL AND usage_limit > 0)
  )
);

-- Auto-update updated_at trigger
CREATE TRIGGER update_coupons_updated_at
  BEFORE UPDATE ON public.coupons
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Enable RLS
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

-- RLS: Admins and super admins can manage coupons
CREATE POLICY "Admins can manage coupons"
  ON public.coupons
  FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- Add coupon fields to reservations table
ALTER TABLE public.reservations
  ADD COLUMN coupon_id uuid REFERENCES public.coupons(id) ON DELETE SET NULL,
  ADD COLUMN coupon_code text,
  ADD COLUMN coupon_discount_amount numeric(10,2) DEFAULT 0,
  ADD COLUMN subtotal_before_discount numeric(10,2);
