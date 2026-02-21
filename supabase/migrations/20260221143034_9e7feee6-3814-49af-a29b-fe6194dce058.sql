-- Drop the old unique constraint on name only
ALTER TABLE public.car_categories DROP CONSTRAINT IF EXISTS car_categories_name_key;

-- Create a new composite unique constraint scoped to tenant
CREATE UNIQUE INDEX car_categories_name_tenant_key ON public.car_categories (name, tenant_id);

-- Do the same for extra_categories if it has a similar constraint
ALTER TABLE public.extra_categories DROP CONSTRAINT IF EXISTS extra_categories_name_key;
CREATE UNIQUE INDEX extra_categories_name_tenant_key ON public.extra_categories (name, tenant_id);