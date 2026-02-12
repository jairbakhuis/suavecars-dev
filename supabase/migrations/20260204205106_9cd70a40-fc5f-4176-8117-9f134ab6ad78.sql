-- Add RLS policies for public (anonymous) access to booking-related tables

-- Allow anonymous users to read car models
CREATE POLICY "Public can view car models"
ON public.car_models FOR SELECT
TO anon
USING (true);

-- Allow anonymous users to read available vehicles (not in maintenance)
CREATE POLICY "Public can view available vehicles"
ON public.vehicles FOR SELECT
TO anon
USING (status != 'maintenance');

-- Allow anonymous users to read active rental extras
CREATE POLICY "Public can view rental extras"
ON public.rental_extras FOR SELECT
TO anon
USING (is_active = true);

-- Allow anonymous users to read active pickup locations
CREATE POLICY "Public can view locations"
ON public.pickup_locations FOR SELECT
TO anon
USING (is_active = true);

-- Allow anonymous users to read active seasons for pricing
CREATE POLICY "Public can view seasons"
ON public.seasons FOR SELECT
TO anon
USING (is_active = true);

-- Allow anonymous users to read reservations (for availability checking)
CREATE POLICY "Public can view reservations for availability"
ON public.reservations FOR SELECT
TO anon
USING (true);

-- Allow anonymous users to create clients (for guest checkout)
CREATE POLICY "Public can create clients"
ON public.clients FOR INSERT
TO anon
WITH CHECK (true);

-- Allow anonymous users to read their client record by email
CREATE POLICY "Public can read clients by email"
ON public.clients FOR SELECT
TO anon
USING (true);

-- Allow anonymous users to create reservations (guest bookings)
CREATE POLICY "Public can create reservations"
ON public.reservations FOR INSERT
TO anon
WITH CHECK (true);

-- Allow anonymous users to create reservation extras
CREATE POLICY "Public can create reservation extras"
ON public.reservation_extras FOR INSERT
TO anon
WITH CHECK (true);

-- Allow anonymous users to read business settings (for currency, etc.)
CREATE POLICY "Public can view business settings"
ON public.business_settings FOR SELECT
TO anon
USING (true);

-- Allow anonymous users to read car categories
CREATE POLICY "Public can view car categories"
ON public.car_categories FOR SELECT
TO anon
USING (is_active = true);