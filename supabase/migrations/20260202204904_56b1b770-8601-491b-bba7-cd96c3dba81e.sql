-- Drop the existing check constraint and add a new one with the updated values
ALTER TABLE public.vehicle_inspections 
DROP CONSTRAINT IF EXISTS vehicle_inspections_inspection_type_check;

ALTER TABLE public.vehicle_inspections 
ADD CONSTRAINT vehicle_inspections_inspection_type_check 
CHECK (inspection_type IN ('pickup', 'return', 'check_out', 'check_in'));