

## Plan: Add Extra Charges to Vehicle Return Flow

### Problem
At vehicle return, tenants sometimes need to charge for items beyond fuel and damage (e.g., cleaning fee, late return fee, toll charges). Currently the return payment step only supports automated fuel charges and damage charges. There is no way to add ad-hoc line items.

### Design

**1. Update `ReturnPaymentFormData` interface** (`ReturnPaymentStep.tsx`)
- Add `extraCharges: Array<{ id: string; description: string; amount: number }>` to the form data type.

**2. Update `ReturnPaymentStep` component** (`ReturnPaymentStep.tsx`)
- Redesign the page as a single consolidated view: a unified "Charges" card that lists all charge categories as rows (rental balance, each damage item, fuel charge, and extra charges) in a clean table-like layout.
- Add an "Add Extra Charge" section at the bottom with a description input and amount input, plus a button to add rows. Each row gets a delete button.
- Include extra charges in the deposit waterfall logic: add a toggle "Apply deposit to extra charges" and "Collect extra charges now" similar to fuel/damage.
- Update `totalCustomerOwes` to include the sum of extra charges.
- Update `updateTotals` to cascade deposit allocation: damages → fuel → extra charges.

**3. Update `VehiclePickupReturn.tsx`**
- Initialize `extraCharges: []` in the `returnPaymentForm` state.
- Include extra charges total in `totalCharges` when building the settlement invoice.
- Add extra charge lines to the settlement invoice notes (e.g., `Extra charge: Cleaning fee: 50`).
- Include extra charges in the `needsReturnPaymentStep` condition.

**4. Update settlement PDF generation** (`send-inspection-email/index.ts`)
- Add `extraCharges` to the `generateSettlementPDF` data interface.
- Render each extra charge as an individual row in the "Charges" section.
- Parse extra charge lines from settlement notes when reconstructing data for the PDF.

**5. Update `needsReturnPaymentStep` logic**
- The return payment step should always show when there's a deposit to handle OR any charges exist, so extra charges added mid-flow will be included. Since extra charges are only added on the payment step itself, we ensure the step is available whenever there's a deposit (already the case).

### Technical Details

**Deposit waterfall order**: Damages → Fuel → Extra Charges → Refund remainder.

**Settlement invoice notes format** (new lines):
```
Extra: Cleaning fee: 50
Extra: Late return: 25
Extra charges total: 75
```

**Form state shape**:
```typescript
extraCharges: Array<{
  id: string;        // uuid for React keys
  description: string;
  amount: number;
}>
```

**Settlement PDF**: Extra charges rendered as individual rows under the "Charges" section, between damage costs and total charges.

### Files to modify
1. `src/components/reservations/ReturnPaymentStep.tsx` — redesign UI, add extra charges, update calculations
2. `src/components/reservations/VehiclePickupReturn.tsx` — init state, include in settlement invoice creation
3. `supabase/functions/send-inspection-email/index.ts` — parse extra charges from notes, render in PDF

