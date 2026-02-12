
-- Add communication_preference to clients table
ALTER TABLE public.clients ADD COLUMN communication_preference text NOT NULL DEFAULT 'email';

-- Add communication_preference to reservations table  
ALTER TABLE public.reservations ADD COLUMN communication_preference text NOT NULL DEFAULT 'email';

-- Add validation trigger for clients
CREATE OR REPLACE FUNCTION public.validate_communication_preference()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.communication_preference NOT IN ('email', 'whatsapp', 'both') THEN
    RAISE EXCEPTION 'communication_preference must be email, whatsapp, or both';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER validate_clients_communication_preference
BEFORE INSERT OR UPDATE ON public.clients
FOR EACH ROW
EXECUTE FUNCTION public.validate_communication_preference();

CREATE TRIGGER validate_reservations_communication_preference
BEFORE INSERT OR UPDATE ON public.reservations
FOR EACH ROW
EXECUTE FUNCTION public.validate_communication_preference();
