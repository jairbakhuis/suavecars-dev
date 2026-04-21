

## Fix overlapping text in two-column PDF rows

### Problem
In the reservation/invoice PDFs, the layout uses a two-column "info row" pattern: a label+value on the left (Pickup Location, Dropoff Location, Reservation #) and a label+value on the right (Start Date, End Date, Contract #). The left value is drawn at a fixed X coordinate with no width limit, so long values like `Hotel / Appartment / Citco Ruyterkade` overflow horizontally and collide with the right column's label, producing the garbled text in your screenshot (`Ruyterk`+`Start Dat` overlapping into `Ruyterkâdé Dat`).

The same issue exists in three places:
1. `supabase/functions/send-reservation-email/index.ts` — `infoRow` / `infoRowRight` helpers (used for emailed rental invoice + merged invoice).
2. `src/lib/invoice-pdf-generator.ts` — same pair of helpers (frontend invoice download).
3. `src/lib/pdf-generator.ts` — `addInfoRow` helper (contract PDF).

### Best approach
Constrain each column's value to its available width and wrap (or, where wrapping would break the row alignment, ellipsize). Wrapping is the safest because location names can legitimately be long and we don't want to lose information.

Concrete changes per helper:

- Compute the **value's max width**:
  - Left value: `halfWidth - labelOffset - gutter` (so it stops before the right column).
  - Right value: `contentWidth - halfWidth - labelOffset` (so it stops at the right margin).
- Use `doc.splitTextToSize(value, maxValueWidth)` to wrap into lines.
- Render each line stacked vertically at the same X.
- Track the **tallest column** in the row (left vs right line count) and advance `y` by `max(leftLines, rightLines) * lineHeight` instead of the current fixed `+= 5`. This keeps both columns vertically aligned even when one wraps to two lines.
- Reduce a small gutter (e.g. 3 mm) between columns to guarantee no kissing of glyphs at the boundary.

### Files to update

1. **`supabase/functions/send-reservation-email/index.ts`**
   - Update `infoRow` and `infoRowRight` to accept/compute a max width and wrap via `splitTextToSize`.
   - Replace the `y += 5` after each pair (Pickup/Start, Dropoff/End, Reservation/Contract) with a helper `infoRowPair(leftLabel, leftValue, rightLabel, rightValue)` that draws both columns and advances `y` by the taller column's height.
   - Apply in both the standalone rental invoice block (~line 414–422) and the merged invoice block (~line 1223–1231).

2. **`src/lib/invoice-pdf-generator.ts`**
   - Same fix applied to the two `RESERVATION SUMMARY` blocks (~line 229 and ~line 1391) and the surrounding `infoRow`/right-column logic (~line 1421).

3. **`src/lib/pdf-generator.ts`**
   - Update `addInfoRow` to wrap long values within its half-width column.
   - For the Lessee/Vehicle Information sections that pair col 1 + col 2 on the same line, introduce a small wrapper that draws both cols and advances `y` by the taller column's wrapped height.

### Out of scope
- No visual redesign of the PDFs — labels, fonts, column positions, and section spacing stay identical; only long values now wrap instead of overflowing.
- No template/config changes; this is a pure rendering fix in the three generators above.

