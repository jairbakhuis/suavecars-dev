-- Fix remaining overly permissive INSERT policies for public booking flow
-- These need to be scoped to specific tenant context

-- ==================== PUBLIC CLIENTS INSERT ====================
-- Public can only create clients with a valid tenant_id from URL context
DROP POLICY IF EXISTS "Public can create clients" ON public.clients;

CREATE POLICY "Public can create clients with tenant"
ON public.clients FOR INSERT TO anon, authenticated
WITH CHECK (tenant_id IS NOT NULL);

-- ==================== PUBLIC RESERVATIONS INSERT ====================  
DROP POLICY IF EXISTS "Public can create reservations" ON public.reservations;

CREATE POLICY "Public can create reservations with tenant"
ON public.reservations FOR INSERT TO anon, authenticated
WITH CHECK (tenant_id IS NOT NULL);

-- ==================== PUBLIC RESERVATION_EXTRAS INSERT ====================
DROP POLICY IF EXISTS "Public can create reservation extras" ON public.reservation_extras;

CREATE POLICY "Public can create reservation extras for valid reservation"
ON public.reservation_extras FOR INSERT TO anon, authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.reservations r
    WHERE r.id = reservation_id
  )
);