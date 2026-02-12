-- Make create_owner_membership trigger idempotent
CREATE OR REPLACE FUNCTION public.create_owner_membership()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.tenant_memberships (user_id, tenant_id, role)
  VALUES (NEW.owner_user_id, NEW.id, 'owner')
  ON CONFLICT (tenant_id, user_id) DO NOTHING;
  RETURN NEW;
END;
$function$;