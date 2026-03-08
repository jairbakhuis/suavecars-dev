

# Customer Exceptions System — Implementation Plan

## Compatibility Check

The prompt references `customers` and `extras` tables — in this codebase they are `clients` and `rental_extras`. Foreign keys will reference those. The `reservation_extras` table already stores per-booking extra pricing (`unit_price`, `total_price`) which can serve as the snapshot mechanism — we just need to add `original_price`, `exception_type`, `exception_id`, and `savings_amount` columns. The prompt's RLS suggestion (`tenant_id = auth.uid()`) is wrong for this app — this platform uses `has_role(auth.uid(), 'admin')` for admin tables. We'll follow the existing pattern.

The client-facing booking site (`Checkout.tsx`) uses `ExtrasSelector` which takes extras with prices. The admin wizard uses `ExtrasSelectionStep`. Both can be modified to accept resolved prices. The `ClientDetailsDialog` already uses tabs — we add a third tab for "Special Pricing".

No conflicts detected with existing coupon system or other features.

---

## 1. Database Migration

**New table: `customer_exceptions`**
- `id`, `tenant_id` (FK → tenants), `client_id` (FK → clients ON DELETE CASCADE), `rental_extra_id` (FK → rental_extras ON DELETE CASCADE)
- `exception_type` text NOT NULL (`free`, `fixed_price`, `percentage_off`)
- `custom_price` numeric(10,2), `discount_percentage` numeric(5,2), `notes` text, `is_active` boolean DEFAULT true
- `created_at`, `updated_at` timestamptz
- UNIQUE(tenant_id, client_id, rental_extra_id)
- Validation trigger (not CHECK) for type-specific field requirements
- `updated_at` trigger using existing `update_updated_at_column()` function
- RLS: `has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'super_admin')` — matching all other admin tables

**Alter `reservation_extras`** — add columns:
- `original_price` numeric(10,2)
- `applied_price` numeric(10,2)
- `exception_type` text (nullable)
- `exception_id` uuid (nullable, FK → customer_exceptions ON DELETE SET NULL)
- `savings_amount` numeric(10,2)

## 2. New Files

### `src/hooks/use-customer-exceptions.ts`
CRUD hooks for `customer_exceptions` table, scoped by `tenantId`. Includes:
- `useCustomerExceptions(clientId)` — fetch all exceptions for a client
- `useCreateCustomerException()`, `useUpdateCustomerException()`, `useDeleteCustomerException()`

### `src/lib/customer-exception-utils.ts`
Contains `resolveCustomerPrice(exceptions, extraId, normalPrice)` — the single source of truth function. Pure function, no DB calls. Takes the pre-fetched exceptions array and resolves the price for one extra.

### `src/components/clients/CustomerExceptionsTab.tsx`
New tab content for the ClientDetailsDialog showing:
- Summary banner with active/inactive counts
- Table of exceptions (extra name, normal price, exception price, savings, status toggle, edit/delete)
- Empty state with "Add Exception" button
- Inline `is_active` toggle with optimistic update

### `src/components/clients/ExceptionFormDialog.tsx`
Modal for add/edit exception:
- Searchable dropdown of rental extras (excluding already-excepted ones on create)
- Visual cards for exception type selection (Free / Fixed Price / Percentage Off)
- Conditional fields based on type
- Live preview card
- Delete confirmation dialog

## 3. Modified Files

### `src/components/clients/ClientDetailsDialog.tsx`
- Add third tab: "Special Pricing" → renders `CustomerExceptionsTab`
- Update TabsList from `grid-cols-2` to `grid-cols-3`

### `src/pages/Clients.tsx`
- Add a "Special Pricing" badge/indicator in the Name column for clients with active exceptions
- Fetch exception counts per client (lightweight query or derive from a hook)

### `src/components/reservations/wizard/ExtrasSelectionStep.tsx`
- When `state.client_id` is set, fetch that client's exceptions
- Call `resolveCustomerPrice()` for each extra to get effective prices
- Show strikethrough original price + "Special pricing applied" label for excepted extras
- Use resolved prices in totals calculation

### `src/components/booking/ExtrasSelector.tsx`
- Accept optional `customerExceptions` prop
- Apply resolved prices, show strikethrough + special pricing label in admin context
- In public context (no admin), just show the lower price silently

### `src/pages/public/Checkout.tsx`
- If client is identified (returning customer by email/phone), fetch their exceptions
- Pass resolved prices to ExtrasSelector — show lower prices without "special pricing" labels

### `src/components/reservations/ReservationWizard.tsx`
- When saving reservation extras, include `original_price`, `applied_price`, `exception_type`, `exception_id`, `savings_amount` in the insert payload

### `src/hooks/use-rental-extras.ts`
- Update `ReservationExtra` interface to include new snapshot fields

### `src/i18n/locales/en.json` + `nl.json`
- Add translation keys for exception-related UI strings

## 4. Booking Persistence

When a booking is confirmed (in both wizard and checkout), each reservation extra row will include:
- `original_price`: the normal price of the extra
- `applied_price`: the actual price charged (after exception)
- `exception_type`: the type if an exception was applied, null otherwise
- `exception_id`: FK to the exception record
- `savings_amount`: `original_price - applied_price`

This ensures historical accuracy regardless of future exception changes.

## 5. Implementation Order

1. Database migration (new table + alter reservation_extras)
2. `use-customer-exceptions.ts` hook
3. `customer-exception-utils.ts` resolver function
4. `CustomerExceptionsTab.tsx` + `ExceptionFormDialog.tsx`
5. Integrate tab into `ClientDetailsDialog.tsx`
6. Add badge indicator to `Clients.tsx`
7. Integrate into `ExtrasSelectionStep.tsx` (admin wizard)
8. Integrate into `ExtrasSelector.tsx` + `Checkout.tsx` (public site)
9. Update booking persistence in `ReservationWizard.tsx` and checkout
10. Add i18n keys

