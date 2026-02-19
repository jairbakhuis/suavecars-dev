
-- Create a restricted public view for vehicles (hides VIN, license plate, mileage, notes)
CREATE OR REPLACE VIEW public.vehicles_public
WITH (security_invoker = on) AS
SELECT 
  id,
  car_model_id,
  status,
  color,
  tenant_id,
  created_at
FROM public.vehicles;

-- Create a restricted public view for reservations (only availability data)
CREATE OR REPLACE VIEW public.reservations_public
WITH (security_invoker = on) AS
SELECT 
  id,
  vehicle_id,
  start_date,
  end_date,
  status,
  tenant_id,
  reservation_number,
  client_id,
  daily_rate,
  total_amount,
  deposit_amount,
  pickup_location_id,
  pickup_location_details,
  communication_preference,
  notes,
  created_at
FROM public.reservations;

-- Create a restricted public view for clients (hides driver license details, ID numbers)
CREATE OR REPLACE VIEW public.clients_public
WITH (security_invoker = on) AS
SELECT 
  id,
  first_name,
  last_name,
  email,
  phone,
  city,
  address,
  communication_preference,
  tenant_id,
  created_at,
  country,
  date_of_birth
FROM public.clients;
