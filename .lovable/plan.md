

## Plan: Add Independent Fuel Charge Collection Toggle in Return Payment Step

### Problem
Currently, when a vehicle is returned with a fuel deficit, the system automatically applies the security deposit to cover fuel charges (via the `useEffect` in `VehiclePickupReturn.tsx` lines 221-239). There is no independent toggle to opt out of applying the deposit to fuel — the fuel section only shows a "Collect Fuel Payment Now" toggle when there's a remaining balance after deposit application.

This is problematic when the deposit was paid by credit card: the tenant may want to refund the full deposit to the card and collect fuel charges separately (cash/card), so the customer gets a clean full refund on their credit card.

### Changes

**1. `src/components/reservations/ReturnPaymentStep.tsx`**
- Add a standalone "Apply deposit to fuel" toggle in the Fuel Charges card, visible whenever there is both a deposit (with remaining balance after damages) and fuel charges
- When the toggle is OFF, the full remaining fuel charge becomes collectible separately via the existing "Collect Fuel Payment Now" toggle
- When the toggle is ON (current behavior), deposit is applied first, and only the remainder is collectible
- This toggle should work independently from the damage deposit toggle

**2. `src/components/reservations/VehiclePickupReturn.tsx`**
- Update the `useEffect` (lines 221-239) to NOT automatically apply deposit to fuel by default — set `applyDepositToFuel: false` and `depositAppliedToFuel: 0` as defaults
- Set `collectFuelPayment: fuelCharge > 0` and `fuelPaymentAmount: fuelCharge` so the default is to collect fuel separately
- The deposit refund amount should default to `depositReceived - depositAppliedToDamages` (full remaining deposit refunded)

**3. Invoice correctness when no money is collected**
- The settlement invoice logic (lines 401-461) already handles the case where `totalPaymentReceived` is 0 — it creates an invoice with `payment_status: "pending"` and records the outstanding amount
- Verify that when all collect toggles are OFF and deposit is fully refunded, the settlement invoice correctly reflects: charges exist but nothing was collected, with status "pending" and the correct `total_amount` showing what's still owed
- The current logic at line 420 (`totalAmount = Math.max(0, netAmount)`) correctly calculates the net amount. When deposit is not applied (`totalDepositApplied = 0`), `netAmount = grossTotal`, so the full charge appears on the invoice as due — this is correct

**4. Update changelog**
- Add entry for this change in `src/lib/changelog.ts`

### Summary of behavior change
- **Before**: Deposit automatically applied to fuel → customer can't get full deposit refund on credit card
- **After**: Deposit NOT applied to fuel by default → admin sees fuel charges as a separate collectible item → can refund full deposit and collect fuel cost via cash/card separately. Admin can still toggle ON to apply deposit to fuel if preferred.

