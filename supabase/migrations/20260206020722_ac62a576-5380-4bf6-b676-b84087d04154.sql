-- Fix RLS policies to allow both anon AND authenticated users to create records for public checkout

-- Drop and recreate clients INSERT policy to cover both roles
DROP POLICY IF EXISTS "Anon can insert clients" ON public.clients;

CREATE POLICY "Public can insert clients with tenant" 
ON public.clients 
FOR INSERT 
TO anon, authenticated
WITH CHECK (tenant_id IS NOT NULL);

-- Ensure reservations INSERT policy covers both roles
DROP POLICY IF EXISTS "Public can create reservations with tenant" ON public.reservations;

CREATE POLICY "Public can create reservations with tenant" 
ON public.reservations 
FOR INSERT 
TO anon, authenticated
WITH CHECK (tenant_id IS NOT NULL);

-- Ensure contracts INSERT policy covers both roles  
DROP POLICY IF EXISTS "Public can create contracts with tenant" ON public.contracts;

CREATE POLICY "Public can create contracts with tenant" 
ON public.contracts 
FOR INSERT 
TO anon, authenticated
WITH CHECK (tenant_id IS NOT NULL);

-- Ensure invoices INSERT policy covers both roles
DROP POLICY IF EXISTS "Public can create invoices with tenant" ON public.invoices;

CREATE POLICY "Public can create invoices with tenant" 
ON public.invoices 
FOR INSERT 
TO anon, authenticated
WITH CHECK (tenant_id IS NOT NULL);

-- Ensure reservation_extras INSERT policy covers both roles
DROP POLICY IF EXISTS "Public can create reservation extras for valid reservation" ON public.reservation_extras;

CREATE POLICY "Public can create reservation extras for valid reservation" 
ON public.reservation_extras 
FOR INSERT 
TO anon, authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM reservations r 
    WHERE r.id = reservation_extras.reservation_id
  )
);