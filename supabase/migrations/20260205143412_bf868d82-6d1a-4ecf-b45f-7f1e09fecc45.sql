-- Create a function that automatically assigns roles when a user signs in
-- if their email is in the authorized_admin_emails table
CREATE OR REPLACE FUNCTION public.auto_assign_role_on_signup()
RETURNS TRIGGER AS $$
DECLARE
  authorized_role app_role;
BEGIN
  -- Check if the new user's email is in the authorized list
  SELECT role INTO authorized_role
  FROM public.authorized_admin_emails
  WHERE email = LOWER(NEW.email);
  
  -- If found, assign the role
  IF authorized_role IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, authorized_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create a trigger on auth.users that fires when a new user is created
-- Note: We need to use a different approach since we can't add triggers to auth schema
-- Instead, we'll create a function that can be called or use profiles table

-- Create trigger on profiles table instead (which is created when user signs up)
DROP TRIGGER IF EXISTS assign_role_on_profile_create ON public.profiles;

CREATE TRIGGER assign_role_on_profile_create
  AFTER INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_assign_role_on_signup();

-- Update the function to work with profiles table
CREATE OR REPLACE FUNCTION public.auto_assign_role_on_signup()
RETURNS TRIGGER AS $$
DECLARE
  authorized_role app_role;
  user_email text;
BEGIN
  -- Get the user's email from auth.users
  SELECT email INTO user_email
  FROM auth.users
  WHERE id = NEW.user_id;
  
  -- Check if the user's email is in the authorized list
  SELECT role INTO authorized_role
  FROM public.authorized_admin_emails
  WHERE email = LOWER(user_email);
  
  -- If found, assign the role
  IF authorized_role IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.user_id, authorized_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Also add a unique constraint on user_roles if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_roles_user_id_role_key'
  ) THEN
    ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_user_id_role_key UNIQUE (user_id, role);
  END IF;
END $$;