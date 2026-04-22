

## Add "Entire reservation" as a discount target

### What you'll see
In the **Reservation Wizard → Extras & Discounts** step (and when editing a reservation), the *Apply to* dropdown on each discount row gets a new top option:

- **Entire reservation** ← new (default for new rows)
- Rental rate
- Pickup fee *(new — currently hidden even though the type allows it)*
- Drop-off fee *(new)*
- *(each selected extra, as today)*

Picking **Entire reservation** applies the discount (fixed $ or %) to the **sum of rental + pickup fee + drop-off fee + all extras**, before tax. So a "10% off everything" or "$50 off the whole booking" works in one row instead of forcing the admin to add separate discounts per item.

### Behavior
- **Fixed amount** on entire reservation: capped at the reservation subtotal (never goes below 0).
- **Percentage** on entire reservation: applied to the full pre-tax subtotal (rental + fees + extras), consistent with how single-target discounts work today.
- **Tax** continues to be calculated on the taxable portion only (rental + extras minus discount), so a whole-invoice discount correctly reduces tax. Pickup/drop-off fees remain non-taxable.
- **Price summary** shows the discount line as `Discount: <reason> (Entire reservation)  -$X.XX`, same visual style as existing discount lines.
- **Quote → reservation conversion**: when a quote with a `discount_amount` is converted, the seeded discount row now defaults its target to `entire_reservation` (was `rental`). More accurate, since quote-level discount is a whole-quote discount.
- **Removing an extra** does not auto-remove an "entire reservation" discount (it only affects extra-targeted ones, as today).

### Where it shows up downstream
No schema changes — the discount is still stored as the resolved amount in `reservations.coupon_discount_amount`/wizard discount labels, and as the single `invoices.discount_amount` field on the auto-created invoice. The only difference is the **label** stored alongside the invoice/notes will read "10% off Entire reservation" instead of just "10% off rental".

The standalone **Edit Invoice** dialog (`Invoices` page) already has a single invoice-level Discount field — no change needed there.

### Out of scope
- Public customer checkout (customers use coupons, not free-form discounts).
- Stacking rules / multiple "entire reservation" rows — they simply sum, same as today's multi-discount behavior.
- Database/schema changes.

### Files to touch
- `src/components/reservations/wizard/types.ts` — add `"entire_reservation"` to `DiscountTarget`; change `initialDiscountConfig.target` default to `"entire_reservation"`.
- `src/components/reservations/wizard/ExtrasSelectionStep.tsx` — handle the new target in `calculateSingleDiscountAmount` (applicable amount = rental + delivery + extras), add the option to the *Apply to* `<Select>`, surface Pickup fee / Drop-off fee options, update `getTargetLabel`.
- `src/components/reservations/ReservationWizard.tsx` — mirror the new branch in `calculateDiscountAmount`; default the quote-prefilled discount target to `entire_reservation`.
- `src/i18n/locales/en.json`, `src/i18n/locales/nl.json` — labels: "Entire reservation" / "Hele reservering", "Pickup fee", "Drop-off fee".

