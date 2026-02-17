

## Summary

Add an editable custom domain field per tenant in the platform's Tenant Management page, so you can set or update a tenant's domain directly from the table.

## What Changes

### Tenant Management Table - Editable Domain Column

Currently the Domain column shows the domain as read-only text (or a dash). This will be changed so that:

- Clicking the domain cell (or an edit icon next to it) opens an inline edit mode with a text input
- You can type/paste a domain and save it
- A small help text shows the DNS instructions (A record to 185.158.133.1) so you can relay this to the tenant
- The save calls the existing `useUpdateTenant` hook with the new `custom_domain` value

### No database or backend changes needed

The `tenants` table already has the `custom_domain` column, and the `useUpdateTenant` hook already supports updating it.

## Technical Details

### File to modify

- `src/pages/platform/TenantManagement.tsx`
  - Import `useUpdateTenant` from `use-tenants`
  - Add state for tracking which tenant is being edited: `editingDomainId` and `editingDomainValue`
  - Replace the static domain cell with a clickable/editable version:
    - When not editing: show domain text with a small edit (Pencil) icon button
    - When editing: show an Input field with Save/Cancel buttons
  - On save, call `updateTenant.mutateAsync({ id, custom_domain: value || null })`
  - Add a small info tooltip or text below the input reminding you of the DNS setup: "Tenant must point an A record to 185.158.133.1"

### No other files need changes

The `useUpdateTenant` hook and database schema already support this.

