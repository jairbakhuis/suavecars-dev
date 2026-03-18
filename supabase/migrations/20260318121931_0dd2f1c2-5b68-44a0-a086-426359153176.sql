
-- 1. Backfill existing clients with no DOB, offsetting duplicates
-- First pass: set all nulls to 1990-01-01
UPDATE public.clients SET date_of_birth = '1990-01-01' WHERE date_of_birth IS NULL;

-- Fix duplicates by offsetting their DOB by 1 day per duplicate
DO $$
DECLARE
  rec RECORD;
  counter INT;
  dup RECORD;
BEGIN
  FOR rec IN 
    SELECT lower(first_name) as fn, lower(last_name) as ln, tenant_id
    FROM public.clients 
    WHERE date_of_birth = '1990-01-01'
    GROUP BY lower(first_name), lower(last_name), tenant_id
    HAVING count(*) > 1
  LOOP
    counter := 0;
    FOR dup IN
      SELECT id FROM public.clients
      WHERE lower(first_name) = rec.fn AND lower(last_name) = rec.ln AND tenant_id = rec.tenant_id AND date_of_birth = '1990-01-01'
      ORDER BY created_at
    LOOP
      IF counter > 0 THEN
        UPDATE public.clients SET date_of_birth = ('1990-01-01'::date + counter) WHERE id = dup.id;
      END IF;
      counter := counter + 1;
    END LOOP;
  END LOOP;
END $$;

-- 2. Drop the old unique index on email+tenant
DROP INDEX IF EXISTS clients_email_tenant_unique;

-- 3. Create new unique index on name+dob+tenant
CREATE UNIQUE INDEX clients_name_dob_tenant_unique 
ON public.clients (lower(first_name), lower(last_name), date_of_birth, tenant_id) 
WHERE date_of_birth IS NOT NULL AND tenant_id IS NOT NULL;

-- 4. Update lookup_client_id function to match on name+dob instead of email
CREATE OR REPLACE FUNCTION public.lookup_client_id(_first_name text, _last_name text, _date_of_birth date, _tenant_id uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $$
  SELECT id FROM public.clients
  WHERE lower(first_name) = lower(_first_name) 
    AND lower(last_name) = lower(_last_name)
    AND date_of_birth = _date_of_birth 
    AND tenant_id = _tenant_id
  LIMIT 1;
$$;
