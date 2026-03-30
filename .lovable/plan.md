

## Unify Organisation Selection with Separate Biller

### Problem
Currently, the "Bill to Organisation?" dropdown only appears when the selected client already has linked organisations. If a client has no linked orgs, or if the user wants to bill to a different org, there's no way to select or create one during reservation creation.

### Solution
Replace the current two separate sections (org billing + manual biller toggle) with a unified biller flow:

1. **Always show the Biller section** (not conditional on linked orgs)
2. When "Separate biller" is toggled ON, show a **biller type selector**: `[ Organisation ] [ Manual ]`
3. **Organisation mode**: Show a searchable select of ALL tenant organisations (not just client-linked ones), with an inline "Add new" option that creates the org and auto-links it to the client
4. **Manual mode**: Show the existing name/email/address fields (current behavior)

### Files to Modify

**`src/components/reservations/wizard/ReservationDetailsStep.tsx`**
- Remove the `linkedOrgs.length > 0` conditional block (lines 871-929)
- Merge org selection into the biller section (lines 931-969)
- When `has_separate_biller` is ON, show a toggle: `[ Organisation ] [ Manual ]`
- Organisation picker: use `useOrganisations()` to list all tenant orgs, highlight client-linked ones
- "Add new" button inside the select opens inline org creation (name + email required, same as OrganisationForm but minimal)
- On org select: set `billing_organisation_id`, auto-fill biller fields, auto-link client to org if not already linked
- On manual select: clear `billing_organisation_id`, show free-text fields

**`src/hooks/use-organisations.ts`**
- No changes needed — `useOrganisations()` already fetches all tenant orgs, `useLinkClientToOrg` handles linking

**`src/components/reservations/wizard/types.ts`**
- No changes needed — `billing_organisation_id` and biller fields already exist

### UX Flow

```text
Biller: [Same as driver] ←→ [Separate biller]  (toggle)

When "Separate biller" ON:
  ┌─────────────────────────────────────────┐
  │ Bill to:  [ Organisation ▾ ]            │
  │                                         │
  │  ○ Acme Corp (linked)                   │
  │  ○ Beta Ltd                             │
  │  ──────────────                         │
  │  + Create new organisation              │
  │                                         │
  │ Or enter manually:                      │
  │  [Switch to manual entry]               │
  └─────────────────────────────────────────┘

OR manual mode:
  ┌─────────────────────────────────────────┐
  │  [Biller Name]                          │
  │  [Biller Email]                         │
  │  [Biller Address]                       │
  │  [Switch to organisation]               │
  └─────────────────────────────────────────┘
```

### Technical Details

- Use `useOrganisations()` for the full org list, `useClientOrganisations(clientId)` to mark which are already linked
- When selecting an unlinked org, call `useLinkClientToOrg().mutateAsync()` to create the link
- Inline org creation: minimal form (name + email), calls `useCreateOrganisation().mutateAsync()`, then links and selects
- The info banner showing "Invoice will be sent to [Org] at [email]" stays as-is when an org is selected
- When toggling biller OFF, clear `billing_organisation_id` and all biller fields

