

## Extend Organisations Feature — Revised Plan

### Confirmed: Demo tenant UUID
Verified via database query: `a0000000-0000-0000-0000-000000000001` (Island Wheels Car Rental, slug: demo) — this is correct and will be used in RLS policies.

---

### Changes from the Previous Plan

1. **Organisation email is mandatory** — `email` column on `organisations` table will be `NOT NULL`
2. **Invoice PDF layout change** — when `billing_organisation_id` is set, show organisation as primary billing party, client as secondary "Renter" line
3. **Reservation history in org detail** — two labeled sections: "Billed to this organisation" and "Reservations by linked clients"
4. **Demo tenant UUID confirmed** — `a0000000-0000-0000-0000-000000000001` is correct

---

### Database Migrations

**Migration 1 — `organisations` table**
```sql
CREATE TABLE public.organisations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  name text NOT NULL,
  industry text,
  email text NOT NULL,  -- MANDATORY
  phone text,
  address text,
  tax_id text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.organisations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant staff can manage organisations"
  ON public.organisations FOR ALL TO authenticated
  USING (is_tenant_staff(auth.uid(), tenant_id))
  WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

CREATE POLICY "Public can view demo tenant organisations"
  ON public.organisations FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001'::uuid);

CREATE TRIGGER update_organisations_updated_at
  BEFORE UPDATE ON public.organisations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
```

**Migration 2 — `organisation_clients` link table**
```sql
CREATE TABLE public.organisation_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL,
  role text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT organisation_clients_unique UNIQUE (organisation_id, client_id)
);
ALTER TABLE public.organisation_clients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant staff can manage organisation clients"
  ON public.organisation_clients FOR ALL TO authenticated
  USING (is_tenant_staff(auth.uid(), tenant_id))
  WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

CREATE POLICY "Public can view demo tenant org clients"
  ON public.organisation_clients FOR SELECT TO anon
  USING (tenant_id = 'a0000000-0000-0000-0000-000000000001'::uuid);
```

**Migration 3 — `billing_organisation_id` on reservations**
```sql
ALTER TABLE public.reservations ADD COLUMN billing_organisation_id uuid;
```

---

### New Files

| File | Purpose |
|------|---------|
| `src/hooks/use-organisations.ts` | CRUD for organisations + link table queries |
| `src/components/clients/OrganisationsTable.tsx` | DataTable for organisations list |
| `src/components/clients/OrganisationDetailDialog.tsx` | Detail dialog with two-section reservation history |
| `src/components/clients/OrganisationForm.tsx` | Add/edit form (email required) |

---

### Modified Files

**`src/pages/Clients.tsx`**
- Replace tabs with pill-style `ToggleGroup`: `[ Clients ] [ Organisations ]`
- Single "+ Add New" button → dialog with pill toggle `[ Client ] [ Organisation ]`
- Organisation form: name (required), email (required), industry, phone, address, tax_id, notes
- Client form: add optional multi-select "Linked Organisations" dropdown

**`src/components/clients/ClientDetailsDialog.tsx`**
- Show all linked organisations as badges (from `organisation_clients`)
- Link/unlink organisations

**`src/components/reservations/wizard/types.ts`**
- Add `billing_organisation_id: string | null` to `WizardState`

**`src/components/reservations/wizard/ReservationDetailsStep.tsx`**
- Tooltip on client selector: "Select the person picking up the vehicle..."
- After client selection, query `organisation_clients` for linked orgs
- If orgs exist, show "Bill to organisation?" dropdown
- Selecting org auto-fills biller fields + sets `billing_organisation_id`
- Show "Invoice will be sent to [Org Name] at [org email]"

**`src/components/reservations/ReservationWizard.tsx`**
- Include `billing_organisation_id` in reservation create payload

**`src/components/reservations/details/ReservationDetailsTab.tsx`**
- When `billing_organisation_id` set, show document routing info

**`src/components/invoices/InvoiceDetailsDialog.tsx`**
- Warning banner when billed-to org is missing address or tax_id

---

### Invoice PDF Changes (`src/lib/invoice-pdf-generator.ts`)

When `billing_organisation_id` is set on the reservation:
- **Primary billing section**: Show "BILLING PARTY" with organisation name, email, address, tax ID
- **Secondary line**: Show "Renter: [client first_name last_name]" — no client address
- When `billing_organisation_id` is NOT set: existing layout unchanged

Same change applied in both `generateInvoicePdf` and `generateMergedPackagePdf` renter/biller sections.

---

### Edge Function: `send-reservation-email/index.ts`

Document routing when `billing_organisation_id` is set:
- Fetch org record from `organisations` table
- Operational docs (confirmation, pickup, return) → `client.email`
- Invoice → `organisation.email`
- When not set → existing behavior unchanged

---

### Organisation Detail Dialog — Reservation History

Two clearly labeled sections:

**"Billed to this organisation"**
- Query: `reservations WHERE billing_organisation_id = org.id`
- Shows: reservation number, driver name, vehicle, dates, total, payment status

**"Reservations by linked clients"**
- Query: `reservations WHERE client_id IN (linked client IDs) AND (billing_organisation_id IS NULL OR billing_organisation_id != org.id)`
- Shows same columns, avoids duplicates with the first section

Summary row at top: total reservations, total invoiced, total outstanding

