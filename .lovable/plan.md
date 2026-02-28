

## Plan: Separate Settlements from Invoices & Prevent Double-Counting

### Changes to `src/pages/Invoices.tsx`

**1. Exclude settlements from stats (lines 327-341)**
- Filter out `invoice_type === 'settlement'` from `totalRevenue`, `totalPaid`, `totalPending`, `totalOverdue` calculations

**2. Exclude settlements from main tabs (lines 143-148)**
- In `tabFilteredInvoices`, always exclude settlements unless `activeTab === 'settlements'`
- The "All" tab shows only rental/damage/fuel

**3. Add "Settlements" tab (line 923)**
- Add `<TabsTrigger value="settlements">Settlements</TabsTrigger>` after Fuel

**4. Update Paid/Balance columns to show reservation-level aggregates (lines 454-490)**
- Build a `reservationTotals` map: for each `reservation_id`, sum `amount_paid` and `(total_amount - amount_paid)` across all non-settlement invoices
- **Paid column**: Show aggregate paid for that reservation
- **Balance column**: Show aggregate outstanding balance for that reservation
- Color-code: green if fully paid, amber if balance remains

**5. Settlement tab columns**
- When `activeTab === 'settlements'`, use different column definitions showing: Settlement #, Reservation, Client, Deposit Held, Total Charges, Deposit Applied, Net Result, Date

**6. Remove "Settlement" from the filter dropdown options (line 114)** since it has its own tab now

### Changes to `src/pages/Dashboard.tsx`

**7. Exclude settlements from income calculations (lines 62-93)**
- Add `.filter(i => i.invoice_type !== 'settlement')` to `paidInvoiceIncome` calculation (line 64)

**8. Exclude settlements from per-vehicle income (lines 117-127)**
- Add `.filter(i => i.invoice_type !== 'settlement')` to the vehicle income loop

### Summary of double-counting prevention
- Settlement invoices are excluded from: stat cards, dashboard income, revenue breakdown per vehicle, and the "All" invoice tab
- Settlements remain viewable in their own dedicated tab as read-only summaries

