-- Business settings table for global configuration
CREATE TABLE public.business_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text UNIQUE NOT NULL,
  value text NOT NULL,
  label text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Insert default tax rate
INSERT INTO public.business_settings (key, value, label, description) VALUES
  ('tax_rate', '0', 'Tax Rate (%)', 'Tax percentage applied to all invoices and contracts');

-- Enable RLS
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;

-- Allow full access (admin only in future)
CREATE POLICY "Allow full access to business_settings"
  ON public.business_settings FOR ALL
  USING (true) WITH CHECK (true);

-- Trigger for updated_at
CREATE TRIGGER update_business_settings_updated_at
  BEFORE UPDATE ON public.business_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Car categories table
CREATE TABLE public.car_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  description text,
  sort_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Insert default categories
INSERT INTO public.car_categories (name, sort_order) VALUES
  ('compact', 1),
  ('sedan', 2),
  ('suv', 3),
  ('luxury', 4),
  ('van', 5),
  ('convertible', 6);

-- Enable RLS
ALTER TABLE public.car_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow full access to car_categories"
  ON public.car_categories FOR ALL
  USING (true) WITH CHECK (true);

CREATE TRIGGER update_car_categories_updated_at
  BEFORE UPDATE ON public.car_categories
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Extra/add-on categories table
CREATE TABLE public.extra_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  description text,
  sort_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Insert default categories
INSERT INTO public.extra_categories (name, sort_order) VALUES
  ('equipment', 1),
  ('insurance', 2),
  ('service', 3),
  ('fee', 4);

-- Enable RLS
ALTER TABLE public.extra_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow full access to extra_categories"
  ON public.extra_categories FOR ALL
  USING (true) WITH CHECK (true);

CREATE TRIGGER update_extra_categories_updated_at
  BEFORE UPDATE ON public.extra_categories
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Configurable options table (for fuel types, transmission, etc.)
CREATE TABLE public.config_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL, -- 'fuel_type', 'transmission', 'insurance_type', 'id_type'
  value text NOT NULL,
  label text NOT NULL,
  sort_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (category, value)
);

-- Insert default options
INSERT INTO public.config_options (category, value, label, sort_order) VALUES
  -- Fuel types
  ('fuel_type', 'petrol', 'Petrol', 1),
  ('fuel_type', 'diesel', 'Diesel', 2),
  ('fuel_type', 'electric', 'Electric', 3),
  ('fuel_type', 'hybrid', 'Hybrid', 4),
  -- Transmission types
  ('transmission', 'automatic', 'Automatic', 1),
  ('transmission', 'manual', 'Manual', 2),
  -- Insurance types
  ('insurance_type', 'basic', 'Basic', 1),
  ('insurance_type', 'standard', 'Standard', 2),
  ('insurance_type', 'full', 'Full Coverage', 3),
  ('insurance_type', 'premium', 'Premium', 4),
  -- ID types
  ('id_type', 'passport', 'Passport', 1),
  ('id_type', 'driver_license', 'Driver''s License', 2),
  ('id_type', 'national_id', 'National ID', 3);

-- Enable RLS
ALTER TABLE public.config_options ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow full access to config_options"
  ON public.config_options FOR ALL
  USING (true) WITH CHECK (true);

CREATE TRIGGER update_config_options_updated_at
  BEFORE UPDATE ON public.config_options
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Seasons table for high/low season pricing
CREATE TABLE public.seasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  rate_multiplier numeric NOT NULL DEFAULT 1.0, -- 1.0 = no change, 1.2 = +20%, 0.9 = -10%
  is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow full access to seasons"
  ON public.seasons FOR ALL
  USING (true) WITH CHECK (true);

CREATE TRIGGER update_seasons_updated_at
  BEFORE UPDATE ON public.seasons
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();