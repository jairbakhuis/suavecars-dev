-- 1) Strip the duplicated " - $X off <word>" tail that appeared after "entire_reservation"
--    e.g. "$35 off entire_reservation - $35 off delivery" -> "$35 off entire_reservation"
UPDATE public.invoices
SET notes = regexp_replace(
  notes,
  '(off entire_reservation)\s*-\s*\$\d+(?:\.\d+)?\s+off\s+\w+',
  '\1',
  'g'
)
WHERE notes ~ 'off entire_reservation\s*-\s*\$\d+(?:\.\d+)?\s+off\s+\w+';

-- 2) Replace the internal key with the friendly label everywhere it appears
UPDATE public.invoices
SET notes = replace(notes, 'off entire_reservation', 'off entire reservation')
WHERE notes LIKE '%off entire_reservation%';
