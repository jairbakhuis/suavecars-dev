

# Fuel Charge Feature

## Overview
Add a fuel cost per 1/8 tank setting, and automatically calculate fuel charges at vehicle return when the fuel level is lower than at pickup. The admin can deduct this from the deposit, just like damage charges.

## How It Works

1. Admin sets a "Fuel price per 1/8 tank" in Settings (General tab) -- e.g. 25 EUR
2. At vehicle return, the system compares pickup fuel level vs return fuel level
3. For each 1/8 difference, the configured price is charged (e.g. pickup=Full, return=4/8 means 4 x 25 = 100 EUR)
4. This fuel charge appears in the Return Payment Step alongside damage charges, with the option to deduct from deposit

## Changes

### 1. Settings - Add fuel price setting
**File: `src/components/settings/GeneralSettingsTab.tsx`**
- Add a new "Fuel Charge" card with an input for "Price per 1/8 tank"
- Saves to `business_settings` with key `fuel_price_per_eighth`

### 2. Return Payment Step - Add fuel charge section
**File: `src/components/reservations/ReturnPaymentStep.tsx`**
- Add `fuelCharge` to props (calculated by parent)
- Display a "Fuel Charges" card (similar to the Damage Charges card) showing:
  - Pickup level, Return level, difference in eighths, price per eighth, total
- Add toggle "Apply deposit to fuel charges" or combine with damage deposit logic
- Include fuel charge in the "Net to Collect" total

### 3. Parent component - Calculate fuel difference
**File: `src/components/reservations/VehiclePickupReturn.tsx`**
- Add a helper that maps fuel levels to numeric eighths: empty=0, two_eighths=2, three_eighths=3, half=4, five_eighths=5, six_eighths=6, seven_eighths=7, full=8
- Fetch the `fuel_price_per_eighth` setting
- Calculate: `fuelCharge = max(0, pickupEighths - returnEighths) * pricePerEighth`
- Pass fuel charge to ReturnPaymentStep
- Include fuel charge in the return payment flow (needsReturnPaymentStep logic)
- On submit, create a "fuel" invoice (similar to damage invoice) or add to damage invoice

### 4. Invoice creation for fuel charges
In the `handleSubmit` function of `VehiclePickupReturn.tsx`:
- If fuel charge > 0, create an invoice with `invoice_type: "fuel"` (or combine with damage invoice notes)
- Support deposit deduction for fuel charges

### 5. Translations
**Files: `src/i18n/locales/en.json`, `src/i18n/locales/nl.json`**
- Add keys for fuel charge setting label, description, and return payment labels

## Technical Details

Fuel level to eighths mapping:
```text
empty         = 0
two_eighths   = 2
three_eighths = 3
half          = 4
five_eighths  = 5
six_eighths   = 6
seven_eighths = 7
full          = 8
```

The `ReturnPaymentFormData` interface will be extended with:
- `applyDepositToFuel: boolean`
- `depositAppliedToFuel: number`
- `collectFuelPayment: boolean`
- `fuelPaymentAmount: number`

The payment step trigger (`needsReturnPaymentStep`) will also check if fuel charge > 0.

No database schema changes needed -- fuel charges use the existing `invoices` table and `business_settings` table.

