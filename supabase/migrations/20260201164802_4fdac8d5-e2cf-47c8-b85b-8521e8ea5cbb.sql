-- Create enums for various statuses
CREATE TYPE public.vehicle_status AS ENUM ('available', 'rented', 'maintenance', 'reserved');
CREATE TYPE public.reservation_status AS ENUM ('pending', 'confirmed', 'active', 'completed', 'cancelled');
CREATE TYPE public.payment_status AS ENUM ('pending', 'paid', 'partial', 'overdue', 'refunded');
CREATE TYPE public.damage_severity AS ENUM ('minor', 'moderate', 'severe');

-- Car Models table (e.g., Suzuki Jimny, Toyota Corolla)
CREATE TABLE public.car_models (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    brand TEXT NOT NULL,
    model TEXT NOT NULL,
    year INTEGER,
    category TEXT, -- SUV, Sedan, Compact, etc.
    seats INTEGER DEFAULT 5,
    transmission TEXT DEFAULT 'automatic',
    fuel_type TEXT DEFAULT 'petrol',
    daily_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
    weekly_rate DECIMAL(10,2),
    monthly_rate DECIMAL(10,2),
    deposit_amount DECIMAL(10,2) DEFAULT 0,
    image_url TEXT,
    features TEXT[], -- AC, GPS, Bluetooth, etc.
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Individual Vehicles (multiple cars of the same model)
CREATE TABLE public.vehicles (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    car_model_id UUID NOT NULL REFERENCES public.car_models(id) ON DELETE CASCADE,
    license_plate TEXT NOT NULL UNIQUE,
    color TEXT,
    vin TEXT,
    mileage INTEGER DEFAULT 0,
    status vehicle_status NOT NULL DEFAULT 'available',
    notes TEXT,
    insurance_expiry DATE,
    registration_expiry DATE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Pickup Locations
CREATE TABLE public.pickup_locations (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    address TEXT NOT NULL,
    city TEXT,
    phone TEXT,
    email TEXT,
    operating_hours TEXT,
    is_active BOOLEAN DEFAULT true,
    latitude DECIMAL(10,8),
    longitude DECIMAL(11,8),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Clients
CREATE TABLE public.clients (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    email TEXT,
    phone TEXT NOT NULL,
    address TEXT,
    city TEXT,
    country TEXT,
    id_type TEXT, -- passport, driver's license, ID card
    id_number TEXT,
    driver_license_number TEXT,
    driver_license_expiry DATE,
    date_of_birth DATE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Reservations/Bookings
CREATE TABLE public.reservations (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    reservation_number TEXT NOT NULL UNIQUE,
    vehicle_id UUID NOT NULL REFERENCES public.vehicles(id),
    client_id UUID NOT NULL REFERENCES public.clients(id),
    pickup_location_id UUID REFERENCES public.pickup_locations(id),
    return_location_id UUID REFERENCES public.pickup_locations(id),
    start_date TIMESTAMP WITH TIME ZONE NOT NULL,
    end_date TIMESTAMP WITH TIME ZONE NOT NULL,
    actual_return_date TIMESTAMP WITH TIME ZONE,
    status reservation_status NOT NULL DEFAULT 'pending',
    daily_rate DECIMAL(10,2) NOT NULL,
    total_amount DECIMAL(10,2) NOT NULL,
    deposit_amount DECIMAL(10,2) DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Contracts
CREATE TABLE public.contracts (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    contract_number TEXT NOT NULL UNIQUE,
    reservation_id UUID NOT NULL REFERENCES public.reservations(id),
    signed_at TIMESTAMP WITH TIME ZONE,
    start_mileage INTEGER,
    end_mileage INTEGER,
    fuel_level_start TEXT,
    fuel_level_end TEXT,
    additional_drivers TEXT[],
    insurance_type TEXT,
    terms_accepted BOOLEAN DEFAULT false,
    signature_url TEXT,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Invoices
CREATE TABLE public.invoices (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    invoice_number TEXT NOT NULL UNIQUE,
    reservation_id UUID NOT NULL REFERENCES public.reservations(id),
    client_id UUID NOT NULL REFERENCES public.clients(id),
    subtotal DECIMAL(10,2) NOT NULL,
    tax_amount DECIMAL(10,2) DEFAULT 0,
    discount_amount DECIMAL(10,2) DEFAULT 0,
    total_amount DECIMAL(10,2) NOT NULL,
    payment_status payment_status NOT NULL DEFAULT 'pending',
    due_date DATE,
    paid_at TIMESTAMP WITH TIME ZONE,
    payment_method TEXT,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Damage Reports
CREATE TABLE public.damage_reports (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    vehicle_id UUID NOT NULL REFERENCES public.vehicles(id),
    reservation_id UUID REFERENCES public.reservations(id),
    reported_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    damage_type TEXT NOT NULL,
    severity damage_severity NOT NULL DEFAULT 'minor',
    location_on_vehicle TEXT,
    description TEXT NOT NULL,
    repair_cost DECIMAL(10,2),
    repaired_at TIMESTAMP WITH TIME ZONE,
    images TEXT[],
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security on all tables
ALTER TABLE public.car_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pickup_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.damage_reports ENABLE ROW LEVEL SECURITY;

-- Create policies for public read access (for this management app, we allow full access)
-- In production, you'd want to restrict this based on user roles
CREATE POLICY "Allow full access to car_models" ON public.car_models FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow full access to vehicles" ON public.vehicles FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow full access to pickup_locations" ON public.pickup_locations FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow full access to clients" ON public.clients FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow full access to reservations" ON public.reservations FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow full access to contracts" ON public.contracts FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow full access to invoices" ON public.invoices FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow full access to damage_reports" ON public.damage_reports FOR ALL USING (true) WITH CHECK (true);

-- Create function to update timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for automatic timestamp updates
CREATE TRIGGER update_car_models_updated_at BEFORE UPDATE ON public.car_models FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_vehicles_updated_at BEFORE UPDATE ON public.vehicles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_pickup_locations_updated_at BEFORE UPDATE ON public.pickup_locations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_clients_updated_at BEFORE UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_reservations_updated_at BEFORE UPDATE ON public.reservations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_contracts_updated_at BEFORE UPDATE ON public.contracts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_invoices_updated_at BEFORE UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_damage_reports_updated_at BEFORE UPDATE ON public.damage_reports FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Create indexes for better performance
CREATE INDEX idx_vehicles_car_model ON public.vehicles(car_model_id);
CREATE INDEX idx_vehicles_status ON public.vehicles(status);
CREATE INDEX idx_reservations_vehicle ON public.reservations(vehicle_id);
CREATE INDEX idx_reservations_client ON public.reservations(client_id);
CREATE INDEX idx_reservations_dates ON public.reservations(start_date, end_date);
CREATE INDEX idx_reservations_status ON public.reservations(status);
CREATE INDEX idx_contracts_reservation ON public.contracts(reservation_id);
CREATE INDEX idx_invoices_reservation ON public.invoices(reservation_id);
CREATE INDEX idx_invoices_client ON public.invoices(client_id);
CREATE INDEX idx_damage_reports_vehicle ON public.damage_reports(vehicle_id);