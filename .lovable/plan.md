

## Add Fuel & Odometer Placeholders to Contract Template

### Summary

Add four new placeholders to the contract template system so tenants can include vehicle condition data at pickup/return time in their contracts.

### New Placeholders

| Placeholder | Description | Source |
|---|---|---|
| `{fuel_out}` | Fuel level at pickup | `contract.fuel_level_start` |
| `{fuel_in}` | Fuel level at return | `contract.fuel_level_end` |
| `{odometer_out}` | Odometer reading at pickup | `contract.start_mileage` |
| `{odometer_in}` | Odometer reading at return | `contract.end_mileage` |

### Files to Change

**1. `src/components/settings/ContractTemplateTab.tsx`**
- Add the 4 new entries to `AVAILABLE_PLACEHOLDERS` array (with descriptions)
- Add sample values to `sampleData` in `getPreviewText()` for live preview

**2. `src/lib/contract-template.ts`**
- Add `fuelOut`, `fuelIn`, `odometerOut`, `odometerIn` optional fields to `ContractData` interface
- Add the 4 placeholder mappings in `processContractTemplate()` — show "—" when data is not yet available (e.g. contract generated before pickup)
- No changes to fallback HTML or text generators (these placeholders only work in custom templates)

**3. Callers that build `ContractData`** — pass the new fields from the contract record:
- `src/components/reservations/wizard/ContractPreviewStep.tsx` — values will be null at booking time, which is fine
- `src/components/clients/ReservationDocumentsCard.tsx` — pass from contract object
- `src/lib/document-package-generator.ts` — pass through from contract data
- `supabase/functions/send-reservation-email/index.ts` — pass from contract record

### What Does Not Change
- No database changes (data already exists on the contracts table)
- No changes to any PDF generation logic
- No changes to any other document types

