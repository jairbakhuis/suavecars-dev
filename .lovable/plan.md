

## Revise the "Add Extra" form so each extra has a structured *type*

### Why
Today an extra is just a free-typed name. To trigger flows like "collect additional driver details" we'd have to match on the name string, which breaks across tenants ("Extra Driver", "Driver 2", different languages). Instead, every extra gets a **type** chosen from a fixed list. That type drives the downstream UX (forms, validation, PDFs), and the tenant only types text when they pick "Other".

### The type list
Three options, stored as a string enum on `rental_extras.extra_type`:

- `additional_driver` — triggers the additional-driver-details capture flow (next step in the roadmap)
- `child_seat` — reserved for future child-seat-specific UX (e.g. age/seat-type)
- `other` — current free-form behavior; tenant types whatever name they want

Default for existing rows = `other`, so nothing breaks.

### UI changes — Settings → Extras

`src/components/settings/ExtrasSettingsTab.tsx` — Add/Edit dialog:

```
┌─────────────────────────────────────┐
│ Type *      [ Additional Driver ▼ ] │   ← new field, first in the form
│ Name *      [ Additional Driver   ] │   ← auto-filled when type ≠ Other,
│                                     │     editable; locked label when type
│                                     │     is fixed (still editable text)
│ Category    [ Service          ▼ ] │
│ Description [                     ] │
│ Daily rate  [ 10              ]   │
│ Flat fee    [ 0               ]   │
│ Icon        [ Users           ]   │
│ Active      [ ●○ ]                  │
└─────────────────────────────────────┘
```

Behavior:
- Picking `Additional Driver` or `Child Seat` pre-fills `name`, `icon`, and `category` with sensible defaults (translated). Tenant can still tweak the displayed name (e.g. "Extra Bestuurder" in NL) — the *type* stays fixed and is what the system reads.
- Picking `Other` clears those defaults and lets the tenant type freely (current behavior).
- Each special type can only be used by **one active extra per tenant** (validation + DB partial unique index). This guarantees the booking flow knows which extra to attach driver-details to. If the tenant tries to mark a second one as `additional_driver`, we show a clear error pointing to the existing one.

### Listing
The Extras table gets a small "Type" badge column so admins can see at a glance which extras are special vs. generic.

### Database

Migration:
```sql
alter table public.rental_extras
  add column extra_type text not null default 'other'
  check (extra_type in ('additional_driver', 'child_seat', 'other'));

-- Only one active special-type extra per tenant
create unique index rental_extras_one_special_per_tenant
  on public.rental_extras (tenant_id, extra_type)
  where extra_type <> 'other' and is_active = true;
```

`supabase/types.ts` regenerates automatically.

### Setup wizard

`src/hooks/use-setup-wizard.ts` — when seeding default extras, set:
- "Additional Driver" → `extra_type = 'additional_driver'`
- "Child Seat" → `extra_type = 'child_seat'`
- everything else → `extra_type = 'other'`

### What this unlocks (next step, not part of this change)
Once shipped, the booking flow (public checkout + admin reservation wizard) can simply do:

```ts
const isDriverExtra = (e) => e.extra_type === 'additional_driver';
```

…and render the additional-driver-details form (first name, last name, DOB, license upload) per quantity. No string matching, language-independent, multi-tenant safe.

### Files to change
- DB migration (new)
- `src/hooks/use-rental-extras.ts` — add `extra_type` to `RentalExtra` interface
- `src/components/settings/ExtrasSettingsTab.tsx` — type selector, defaults, validation, table column
- `src/hooks/use-setup-wizard.ts` — seed `extra_type` on default extras
- `src/i18n/locales/en.json`, `src/i18n/locales/nl.json` — labels for the three types

### Out of scope (handled in the next plan after you approve this)
- The actual additional-driver-details form, contract storage, PDF rendering, license upload bucket policies. We'll plan that once this typing foundation is in.

