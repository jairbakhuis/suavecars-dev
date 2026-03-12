

## Plan: Bulletproof Invoice Management with Zoho Sync Awareness

### Issues Found

1. **`handleSavePayment` in InvoiceDetailsDialog doesn't update `amount_paid`**: When changing status to "paid" via the Edit Payment form, only `payment_status`, `payment_method`, `paid_at`, and `paid_date` are saved — `amount_paid` is never set to `total_amount`. This means the balance column stays wrong after marking paid.

2. **No `amount_paid` validation for "partial" status**: In both the edit form (Invoices.tsx) and the Update Payment form (InvoiceDetailsDialog), a user can select "partial" without entering any amount_paid, resulting in a partial invoice with $0 paid.

3. **No paid date picker in Invoices.tsx edit form**: The edit dialog (pencil icon) has no way to set a paid date when changing status to paid. The `handleSubmit` only sets `paid_at` but not `paid_date`.

4. **Refunded invoices counted as income**: Dashboard `paidInvoiceIncome` (line 82-84) includes refunded invoices in the "paid" filter — they're not excluded. Invoices.tsx stats also don't account for refunds.

5. **Tax and discount missing from invoice overview stats**: The stat cards only show Total Revenue, Total Paid, Pending, and Overdue. No breakdown of total tax collected or total discounts given.

6. **Zoho sync not triggered after payment updates**: When an invoice is marked as paid via `handleSavePayment`, `handleQuickPayFull`, or `handleRecordPayment`, Zoho is never notified of the payment change. A previously synced invoice becomes stale.

7. **Edit form allows `amount_paid` > `total_amount`**: No max constraint on the amount_paid input in the Invoices.tsx edit form.

8. **`handleSubmit` in Invoices.tsx doesn't set `paid_date`**: When editing and status is "paid", `paid_at` is set but `paid_date` is not — causing inconsistency with InvoiceDetailsDialog which does set both.

---

### Changes

#### 1. Fix `handleSavePayment` — set `amount_paid` when marking paid
**File**: `src/components/invoices/InvoiceDetailsDialog.tsx` (~line 294)

Add `amount_paid` to the update payload:
- Status → "paid": set `amount_paid: invoice.total_amount`
- Status → "partial": keep existing `amount_paid` (user must have set it via Record Payment)
- Status → "pending": set `amount_paid: 0`
- Status → "refunded": keep existing `amount_paid`

#### 2. Add partial payment amount input to Edit Payment form
**File**: `src/components/invoices/InvoiceDetailsDialog.tsx` (~line 850-960)

When "partial" is selected in the status dropdown, show an amount input field so the user must specify how much has been paid. Disable Save if partial and amount is 0 or >= total.

#### 3. Smart status + paid date in Invoices.tsx edit form
**File**: `src/pages/Invoices.tsx` (~line 718-785)

- When status changes to "paid": auto-fill `amount_paid = calculateTotal()`, show paid date picker (Paid Today / Pick a Date).
- When status changes to "partial": validate amount_paid > 0 and < total. Show warning if not.
- When status changes to "pending": reset amount_paid to 0.
- Add `paid_date` to the form state and pass it through `handleSubmit`.
- Disable "Update Invoice" button if status is "paid" and no date selected.

#### 4. Handle refunded invoices in financial calculations
**File**: `src/pages/Dashboard.tsx` (~line 80-84)

- Exclude `payment_status === "refunded"` from `paidInvoiceIncome`.
- Optionally add refunded total as a separate metric.

**File**: `src/pages/Invoices.tsx` (~line 396-412)

- Exclude refunded from `totalPaid`.
- Add a "Refunded" stat card showing total refunded amount and count.

#### 5. Add Tax & Discount stat cards to Invoices overview
**File**: `src/pages/Invoices.tsx` (stats section)

Add two computed values:
- `totalTax = nonSettlementInvoices.reduce(sum + tax_amount)`
- `totalDiscount = nonSettlementInvoices.reduce(sum + discount_amount)`

Render as additional stat cards in the grid.

#### 6. Auto-trigger Zoho re-sync after payment status changes
**File**: `src/components/invoices/InvoiceDetailsDialog.tsx`

After successful `handleSavePayment`, `handleQuickPayFull`, and `handleRecordPayment`:
- Check if `invoice.zoho_invoice_id` exists (was previously synced).
- If so, automatically call `syncToZoho.mutateAsync(invoice.id)` to push updated payment status to Zoho.
- Show a toast: "Payment updated. Syncing to Zoho..."

#### 7. Add validation guards
**File**: `src/pages/Invoices.tsx` edit form

- Cap `amount_paid` input at `max={calculateTotal()}`.
- When user types amount_paid, auto-derive status (existing logic is fine, just add the max).

**File**: `src/components/invoices/InvoiceDetailsDialog.tsx`

- In the partial payment form, ensure `paymentAmount` doesn't exceed `remainingBalance` (already has `max` prop but no enforcement on submit — add a guard).

#### 8. Fix `handleSubmit` to include `paid_date`
**File**: `src/pages/Invoices.tsx` (~line 280-296)

Add `paid_date` to the update payload when status is "paid", mirroring InvoiceDetailsDialog behavior.

---

### Technical Details

- Form state in Invoices.tsx gets a new `paid_date: string | null` field.
- The paid date picker in the edit form reuses the same Calendar/Popover pattern from InvoiceDetailsDialog.
- Zoho auto-re-sync uses the existing `useSyncInvoiceToZoho` hook — fire-and-forget after payment update succeeds, with error handling via existing toast in the hook.
- Stat cards grid in Invoices.tsx expands from 4 to 6 cards (adding Tax, Discount; potentially Refunded as a 7th or merged with existing).
- All changes are UI-only and hook-level — no database migrations needed.

