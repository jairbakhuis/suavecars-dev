
-- Migrate existing invoice notes data to invoice_items
-- Parse semicolon-separated line items from the first line of notes
DO $$
DECLARE
  inv RECORD;
  first_line TEXT;
  parts TEXT[];
  part TEXT;
  colon_idx INT;
  item_desc TEXT;
  item_amount NUMERIC;
  parsed_any BOOLEAN;
BEGIN
  FOR inv IN
    SELECT id, tenant_id, notes, invoice_type, subtotal, total_amount
    FROM public.invoices
    WHERE notes IS NOT NULL AND notes <> ''
  LOOP
    parsed_any := FALSE;
    
    -- Get the first line before any separator
    first_line := split_part(split_part(inv.notes, E'\n', 1), '---', 1);
    first_line := trim(first_line);
    
    -- Only try to parse if it contains semicolons (structured data)
    IF first_line LIKE '%;%' THEN
      parts := string_to_array(first_line, ';');
      FOREACH part IN ARRAY parts
      LOOP
        part := trim(part);
        IF part = '' THEN CONTINUE; END IF;
        
        -- Find last colon
        colon_idx := length(part) - position(':' in reverse(part)) + 1;
        IF colon_idx > 0 AND colon_idx < length(part) THEN
          item_desc := trim(substring(part from 1 for colon_idx - 1));
          BEGIN
            item_amount := trim(substring(part from colon_idx + 1))::numeric;
            IF item_desc <> '' AND item_amount IS NOT NULL THEN
              INSERT INTO public.invoice_items (invoice_id, tenant_id, description, quantity, unit_amount, total_amount, line_type)
              VALUES (
                inv.id,
                inv.tenant_id,
                item_desc,
                1,
                item_amount,
                item_amount,
                CASE
                  WHEN item_desc ILIKE '%rental%' OR item_desc ILIKE '%vehicle%' THEN 'rental'
                  WHEN item_desc ILIKE '%fuel%' THEN 'fee'
                  WHEN item_desc ILIKE '%damage%' THEN 'other'
                  WHEN item_desc ILIKE '%discount%' THEN 'discount'
                  ELSE 'other'
                END
              );
              parsed_any := TRUE;
            END IF;
          EXCEPTION WHEN OTHERS THEN
            -- Skip non-numeric amounts
            NULL;
          END;
        END IF;
      END LOOP;
    END IF;
    
    -- If nothing was parsed, insert a single fallback row
    IF NOT parsed_any THEN
      INSERT INTO public.invoice_items (invoice_id, tenant_id, description, quantity, unit_amount, total_amount, line_type)
      VALUES (
        inv.id,
        inv.tenant_id,
        CASE inv.invoice_type
          WHEN 'rental' THEN 'Vehicle Rental'
          WHEN 'damage' THEN 'Damage Repair Costs'
          WHEN 'fuel' THEN 'Fuel Charge'
          WHEN 'settlement' THEN 'Settlement Charges'
          ELSE 'Invoice Charges'
        END,
        1,
        inv.subtotal,
        inv.subtotal,
        COALESCE(inv.invoice_type, 'other')
      );
    END IF;
  END LOOP;
END;
$$;
