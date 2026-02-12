
-- Remove the incorrect trigger on profiles table (it uses NEW.id which is profile id, not user_id)
DROP TRIGGER IF EXISTS assign_role_on_profile_create ON public.profiles;

-- Also remove duplicate trigger on tenants
DROP TRIGGER IF EXISTS on_tenant_created_membership ON public.tenants;
