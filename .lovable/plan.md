
## SaaS Platform Setup Plan

### What's Already Done (database is ready)
- `tenants` table with slug, custom_domain, subscription_status, owner_user_id
- `tenant_memberships` table linking users to tenants with roles (owner/admin/staff)
- `platform_invoices` table for per-tenant billing
- `user_roles` with super_admin/admin/staff roles
- `tenant_id` columns on all data tables
- Auto-role-assignment trigger on signup
- 0 tenants, 0 admin emails -- clean slate

### What Needs to Be Built

#### Phase 1: Root Login Page + Super Admin Setup

**Replace `/` route** -- Instead of the tenant booking site or marketing page, make `/` a simple login page (reuse the existing Auth component style). After login:
- Super admins go to `/admin` (platform management)
- Tenant admins go to their tenant dashboard (based on tenant membership)

**Files changed:**
- `src/App.tsx` -- Route `/` to new login/redirect page
- `index.html` -- Remove "GD Carrental" branding, use generic title
- Remove or repurpose `MarketingHome.tsx` and `Home.tsx`

#### Phase 2: Super Admin Platform Pages

**New pages under `/admin/`** (protected, super_admin only):

1. **Platform Dashboard** (`/admin`) -- Overview: total tenants, total vehicles across all tenants, platform revenue
2. **Tenant Management** (`/admin/tenants`) -- List/create/edit tenants, see vehicle count per tenant, subscription status, trial end date
3. **Platform Invoices** (`/admin/invoices`) -- Generate monthly invoices per tenant based on their vehicle count, view/manage payment status

**New files:**
- `src/pages/platform/PlatformDashboard.tsx`
- `src/pages/platform/TenantManagement.tsx`
- `src/pages/platform/PlatformInvoices.tsx`
- `src/components/platform/PlatformLayout.tsx` -- Sidebar with platform nav (Dashboard, Tenants, Invoices)
- `src/components/platform/CreateTenantDialog.tsx` -- Form: name, slug, owner email, custom domain
- `src/components/platform/GenerateInvoiceDialog.tsx` -- Select tenant, auto-calculate vehicle count x rate
- `src/hooks/use-tenants.ts` -- CRUD for tenants (super admin)
- `src/hooks/use-platform-invoices.ts` -- CRUD for platform invoices

#### Phase 3: Auth Updates

- Update `use-auth.ts` to expose `isSuperAdmin` flag
- Update `ProtectedRoute.tsx` to support `requireSuperAdmin` prop
- Create a post-login redirect component that sends super admins to `/admin` and tenant users to their tenant's admin panel

#### Phase 4: Tenant-Scoped Routing

Tenant admins access their panel via:
- `/t/:slug/admin/` -- tenant admin dashboard
- `/t/:slug/` -- tenant's public booking site
- Or via custom domain (resolved by looking up `custom_domain` in `tenants` table)

**New file:**
- `src/contexts/TenantContext.tsx` -- Provider that resolves tenant from URL slug or custom domain, provides `tenant_id` to all child components

**Update all data hooks** to filter by `tenant_id` from context.

#### Phase 5: Tenant Onboarding Flow

When super admin creates a tenant:
1. Insert into `tenants` table
2. Add owner email to `authorized_admin_emails` with tenant_id
3. Owner signs up, trigger auto-assigns role + tenant membership
4. Owner lands in their tenant admin panel, configures business settings

#### Phase 6: Branding Cleanup

- Remove all "GD Carrental" and "SuaveCars" hardcoded references
- `AppLayout.tsx` -- Use tenant context for business name/logo (for tenant admins)
- `PlatformLayout.tsx` -- Generic platform branding (for super admins)

### Database Changes Needed

- Add RLS policies on `tenants` for super_admin INSERT/DELETE
- Add a database function to count vehicles per tenant (for invoicing)
- No new tables needed -- everything exists

### Implementation Order

1. Clean branding + make `/` a login page
2. Add `isSuperAdmin` to auth + update ProtectedRoute
3. Build PlatformLayout + PlatformDashboard
4. Build TenantManagement page (list/create tenants)
5. Build PlatformInvoices page (generate/manage invoices)
6. Build TenantContext + tenant-scoped routing
7. Update all data hooks with tenant_id filtering
8. Wire up tenant admin panel + public booking site under `/t/:slug/`

### Technical Notes

- The `platform_invoices` table already has: tenant_id, vehicle_count, unit_price, subtotal, tax_amount, total_amount, billing_period_start/end, payment_status
- Pricing tiers from MarketingHome can be reused: $5.60/car (1-10), $5.30 (11-25), $5.00 (26-50), $4.75 (51-100)
- Custom domain support: TenantContext checks `window.location.hostname` against `tenants.custom_domain` column
- Existing tenant RLS already allows super_admin to view/update all tenants, but INSERT needs a policy addition
