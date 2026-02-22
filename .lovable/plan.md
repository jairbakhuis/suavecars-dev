

## Fix Default Exchange Rate and Add Currency Input Selector to Fleet Dialogs

### What's changing

**1. Fix the wrong XCG default exchange rate**

The current default rate for XCG is set to 1.79 (relative to USD), which is incorrect. The correct value for 1 XCG is approximately 0.56 USD (or 0.471714 EUR). The `DEFAULT_RATES_TO_USD` map will be updated to reflect the accurate rate.

**2. Remove hardcoded euro symbol from dialog labels**

Three dialogs currently show `Amount (€)` regardless of the tenant's base currency. These will be updated to dynamically show the base currency symbol from settings.

**3. Add currency input selector to all three fleet dialogs**

Each dialog (Road Tax, Insurance, Inspection) will get a small currency dropdown next to the amount field. When a tenant selects a different currency (e.g. XCG), a conversion preview will appear showing the equivalent in the base currency. On save, the amount is converted and stored in the base currency.

### Technical Details

**File: `src/hooks/use-currency.ts`**
- Update `DEFAULT_RATES_TO_USD` to use the correct XCG rate: `XCG: 0.56` (approximately 1 XCG = 0.56 USD, which gives 1 XCG = ~0.47 EUR)
- Add a new exported helper function `convertToBaseCurrency(amount, fromCurrency, baseCurrency, settings)` that divides by the exchange rate to convert back to the base currency. This reuses the existing rate lookup logic.

**File: `src/components/fleet/VehicleRoadTaxDialog.tsx`**
- Import `useCurrency`, `SUPPORTED_CURRENCIES`, and `formatCurrency`
- Add `inputCurrency` state (defaults to base currency)
- Replace hardcoded `Amount (€)` label with `Amount ({currencySymbol})`
- Add a currency `Select` dropdown next to the amount input
- Show a conversion preview below the amount when `inputCurrency` differs from base (e.g. "= EUR 100.00")
- On submit, convert the entered amount to the base currency before saving
- Append original payment info to the notes field (e.g. "Paid: cg179.00 XCG")

**File: `src/components/fleet/VehicleInsuranceDialog.tsx`**
- Same pattern as Road Tax: add `inputCurrency`, currency selector next to premium amount, conversion preview, convert on save

**File: `src/components/fleet/VehiclePeriodicInspectionDialog.tsx`**
- Same pattern: add `inputCurrency`, currency selector next to cost field, conversion preview, convert on save

### No database changes needed

Amounts continue to be stored in the base currency. The tab views already use `formatBase()` from `useCurrency()` to display amounts correctly.

