
## SaaS Platform Setup Plan

### What's Already Done (database is ready)
- `tenants` table with slug, custom_domain, subscription_status, owner_user_id
- `tenant_memberships` table linking users to tenants with roles (owner/admin/staff)
- `platform_invoices` table for per-tenant billing
- `user_roles` with super_admin/admin/staff roles
- `tenant_id` columns on all data tables
- Auto-role-assignment trigger on signup
- 0 tenants, 0 admin emails -- clean slate

### ✅ Phase 1: Root Login Page + Super Admin Setup — DONE
### ✅ Phase 2: Super Admin Platform Pages — DONE
### ✅ Phase 3: Auth Updates — DONE
### ✅ Phase 4: Tenant-Scoped Routing — DONE
### ✅ Phase 5: Tenant Onboarding Flow — DONE
### ✅ Phase 6: Branding Cleanup — DONE

### Remaining Work
- Vehicles page (`src/pages/public/Vehicles.tsx`) may still have hardcoded links to vehicle detail pages — needs verification
- Some booking sub-components may reference absolute paths
- The `use-maintenance.ts`, `use-vehicle-inspections.ts`, `use-vehicle-insurance.ts`, `use-vehicle-road-tax.ts` hooks still need tenant_id filtering
- End-to-end testing of full flow: create tenant → owner signup → tenant admin panel → public booking
