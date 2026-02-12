-- Step 2: Create is_super_admin() security definer function
CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = 'super_admin'
  )
$$;

-- Step 3: Create platform_invoices table for subscription billing
CREATE TABLE public.platform_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  invoice_number text NOT NULL UNIQUE,
  billing_period_start date NOT NULL,
  billing_period_end date NOT NULL,
  vehicle_count integer NOT NULL DEFAULT 0,
  unit_price numeric NOT NULL DEFAULT 0,
  subtotal numeric NOT NULL DEFAULT 0,
  tax_amount numeric NOT NULL DEFAULT 0,
  total_amount numeric NOT NULL DEFAULT 0,
  payment_status public.payment_status NOT NULL DEFAULT 'pending',
  paid_at timestamp with time zone,
  notes text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Step 4: Enable RLS on platform_invoices
ALTER TABLE public.platform_invoices ENABLE ROW LEVEL SECURITY;

-- Step 5: Create RLS policies for platform_invoices (super_admin only)
CREATE POLICY "Super admins can view all platform invoices"
ON public.platform_invoices
FOR SELECT
USING (is_super_admin(auth.uid()));

CREATE POLICY "Super admins can create platform invoices"
ON public.platform_invoices
FOR INSERT
WITH CHECK (is_super_admin(auth.uid()));

CREATE POLICY "Super admins can update platform invoices"
ON public.platform_invoices
FOR UPDATE
USING (is_super_admin(auth.uid()));

CREATE POLICY "Super admins can delete platform invoices"
ON public.platform_invoices
FOR DELETE
USING (is_super_admin(auth.uid()));

-- Step 6: Add RLS policy for super_admins to view all tenants data
CREATE POLICY "Super admins can view all tenants"
ON public.tenants
FOR SELECT
USING (is_super_admin(auth.uid()));

CREATE POLICY "Super admins can update all tenants"
ON public.tenants
FOR UPDATE
USING (is_super_admin(auth.uid()));

-- Step 7: Add trigger for updated_at
CREATE TRIGGER update_platform_invoices_updated_at
BEFORE UPDATE ON public.platform_invoices
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();