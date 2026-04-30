## Two bugs in the reservation Total Price Breakdown

### Bug A — Wrong "Subtotal" in tax-inclusive mode

**Where:** `src/components/reservations/details/ReservationDetailsTab.tsx`, line 1826.

**Current code:**
```tsx
<span>${(showInclBreakdown ? grandTotal : subtotalBeforeDiscount).toFixed(2)}</span>
```

In tax-inclusive mode (Kubus has `rates_include_tax = true`, 9% tax), the "Subtotal" row displays `grandTotal` ($384) — which is the **post-discount** total — instead of the actual sum of the line items above it ($464 + $17.50 + $17.50 = **$499**). The line items are already shown at gross/inclusive amounts, so they should add up to the displayed Subtotal.

The result the user sees:
```
Vehicle Rental         $464.00
Pickup Fee              $17.50
Drop-off Fee            $17.50
Subtotal               $384.00  ← wrong (should be $499.00)
Discount              -$115.00
Total                  $384.00
```

**Fix:** Always display `subtotalBeforeDiscount` for the Subtotal row, regardless of tax mode:
```tsx
<span>${subtotalBeforeDiscount.toFixed(2)}</span>
```

`subtotalBeforeDiscount` already sums the gross line items in both inclusive and exclusive modes (verified via `pricingBreakdown.subtotalBeforeDiscount`).

### Bug B — Discount label leaks raw target key (`entire_reservation`)

**Where:** Same file, lines 718 & 731 (serialization) plus 674–684 (parser).

When the user picks the new "Entire reservation" target option, the label saved/displayed becomes:
> `$35 off entire_reservation - $35 off delivery`

instead of the intended:
> `$35 off entire reservation`

Two issues:

1. **Lines 718 & 731** write the raw enum (`r.target`) into the persisted string:
   ```ts
   `${...} off ${r.target}${r.label ? ` - ${r.label}` : ""}`
   ```
   For `entire_reservation`, this leaks the underscore key into UI/notes.

2. **Lines 674–684** parser uses `\S+` to capture the target token, so any user-typed freeform label like `"$35 off delivery"` gets re-parsed as a target on the next round-trip — producing the duplicated `$35 off entire_reservation - $35 off delivery` text.

**Fix:**
- Add a small `formatTarget(target)` helper that maps known keys to friendly text:
  - `entire_reservation` → `"entire reservation"`
  - `rental` → `"rental"`, `delivery` → `"delivery"`, `both` → `"rental & delivery"`
  - Any UUID → look up in `rentalExtras` and use the extra's name; fall back to the raw value.
- Use `formatTarget(r.target)` in both serialization sites (lines 718, 731).
- In the parser (674–684), match the target against the **known set** of friendly tokens (and known extra names), reverse-mapping back to the canonical key. If no match, default `target = "rental"` and treat the rest of the entry as the freeform label. This stops freeform labels from poisoning the target on edit.

### Bug B cleanup — existing corrupted labels

Some Kubus reservations already have `entire_reservation` literal stored in their notes/discount label. A targeted SQL migration will:
- Replace `off entire_reservation` with `off entire reservation` in the relevant column.
- Strip duplicated trailing `; $X off <word> - $X off <word>` segments where the second clause is a label fragment, not a real discount entry.

Migration is read-and-update only; rows without these patterns are untouched.

## Files to change

- `src/components/reservations/details/ReservationDetailsTab.tsx`
  - Line 1826 — Subtotal always uses `subtotalBeforeDiscount`.
  - Add `formatTarget` helper near the discount logic.
  - Lines 718 & 731 — use `formatTarget(r.target)`.
  - Lines 674–684 — tighten parser to known target tokens.
- New migration `supabase/migrations/<timestamp>_fix_discount_labels.sql` — clean up corrupted `entire_reservation` strings in existing reservations.

## Verification

After fix, the Kubus reservation should display:
```
Vehicle Rental (8 days × $58/day)   $464.00
Pickup Fee                           $17.50
Drop-off Fee                         $17.50
─────────────────────────────────────────────
Subtotal                            $499.00
Discount ($80 off rental ...; $35 off entire reservation)  -$115.00
Security Deposit (refundable)       $200.00 [Pending]
─────────────────────────────────────────────
Total Amount                        $384.00
Incl. Tax (9%)                       $31.71
```
