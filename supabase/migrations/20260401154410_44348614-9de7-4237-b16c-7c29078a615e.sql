-- Add setup_wizard_completed column to tenants
ALTER TABLE public.tenants
ADD COLUMN setup_wizard_completed boolean NOT NULL DEFAULT false;

-- Mark all existing tenants as completed so they skip the wizard
UPDATE public.tenants SET setup_wizard_completed = true;