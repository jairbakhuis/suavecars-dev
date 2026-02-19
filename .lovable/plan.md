
# Tenant Service Agreement — Digital Signing Flow (with BMC Logo)

## Overview

Build the complete Terms of Service signing workflow for new tenants, now including the Bakhuis Management & Consultancy logo embedded at the top of the generated PDF. The logo will be copied from the uploaded image to `src/assets/bmc-logo.png` and imported into the PDF generator.

---

## What Will Be Built

### 0. Logo Asset Setup
- Copy `user-uploads://BMC_logo_los.png` to `src/assets/bmc-logo.png`
- Import it into `src/lib/tos-pdf-generator.ts` as an ES6 module (same pattern as `vehicleDiagramImage` in `document-package-generator.ts`)
- Embed it at the top of every generated ToS PDF using `pdf.addImage()` — centered, ~50mm wide, giving it a professional header appearance above the "SUAVECARS — TERMS OF SERVICE AGREEMENT" title

---

### 1. Database Migration
A new table `tenant_agreements` stores the agreement signing record:

```text
tenant_agreements
  id             uuid PK
  tenant_id      uuid FK → tenants.id
  signed_at      timestamptz
  signed_by_name text        (authorized representative name)
  business_name  text
  signature_url  text        (path in storage bucket)
  ip_address     text
  terms_version  text        ("v1.0-2026")
  created_at     timestamptz
```

RLS policies:
- Super admins (platform role) can SELECT all rows
- Tenant owners can INSERT and SELECT their own row (scoped by tenant_id matching their membership)

A storage bucket `tenant-agreements` (private) is created via SQL migration to store the signed PDF blobs.

---

### 2. PDF Generator — `src/lib/tos-pdf-generator.ts`

New utility using jsPDF (already installed). It generates the full Suavecars ToS as a clean multi-page PDF:

**Page layout:**
- BMC logo centered at the top (~50mm wide)
- "SUAVECARS — TERMS OF SERVICE AGREEMENT" title below logo
- "Effective Date / Platform / Legal Entity" header block
- All 11 sections rendered with bold section titles and wrapped body text
- Automatic page breaks using the same `checkPageBreak` pattern from the existing generators
- Signature block on the final page:
  - Business Name (filled)
  - Authorized Representative (filled)
  - Drawn signature image embedded via `pdf.addImage()`
  - Date/timestamp
  - Footer: IP address + terms version for audit trail

---

### 3. Agreement Hook — `src/hooks/use-tenant-agreement.ts`

Simple hook providing:
- `useTenantAgreement(tenantId)` — fetches a single agreement row for a given tenant (used by super admin overview)
- `useMyAgreement(tenantId)` — used by tenant on login to check if they have signed
- `useSignAgreement()` — mutation that:
  1. Generates the PDF blob
  2. Uploads it to `tenant-agreements/{tenantId}/signed-agreement.pdf` in storage
  3. Inserts the `tenant_agreements` row

---

### 4. Agreement Signing Dialog — `src/components/platform/TenantAgreementDialog.tsx`

A full-screen blocking dialog shown before the tenant can access their dashboard. Contains:
- Scrollable ToS text (all 11 sections in a clean readable card)
- "Business Name" field (pre-filled from their tenant record)
- "Authorized Representative Name" text input
- `InlineSignaturePad` (reuse existing component from `src/components/reservations/wizard/InlineSignaturePad.tsx`)
- Checkbox: "I agree to the Terms of Service and authorize monthly invoicing including applicable 6% O.B."
- Submit button — triggers PDF generation, storage upload, and database insert — then dismisses the dialog

---

### 5. Login Integration — `src/pages/platform/LoginRedirect.tsx`

After the tenant is resolved from `useTenantMemberships`, a check runs against `tenant_agreements`:
- If no signed agreement exists → render `TenantAgreementDialog` overlaid on top of everything (before routing to the dashboard)
- If signed → normal redirect to dashboard

---

### 6. Super Admin Overview Updates

**`src/pages/platform/TenantManagement.tsx`**
- New "Agreement" column in the tenant table
- Green "Signed" badge (shows date) or amber "Pending" badge
- Clicking the signed badge opens a mini-modal to download the PDF

**`src/components/platform/TenantDetailsDialog.tsx`**
- New "Service Agreement" section at the bottom showing:
  - Signed by (representative name)
  - Signed at (date/time)
  - Business name on agreement
  - IP address recorded
  - "Download Signed PDF" button (fetches a signed URL from the private bucket)

---

## Files to Create / Modify

### New Files
- `src/assets/bmc-logo.png` (copied from upload)
- `src/lib/tos-pdf-generator.ts` — PDF with logo + all 11 ToS sections + signature embedding
- `src/hooks/use-tenant-agreement.ts` — data hooks
- `src/components/platform/TenantAgreementDialog.tsx` — blocking signing UI

### Modified Files
- `src/pages/platform/LoginRedirect.tsx` — agreement gate check
- `src/pages/platform/TenantManagement.tsx` — Agreement column + badges
- `src/components/platform/TenantDetailsDialog.tsx` — Agreement section + download

### Database (via migration)
- Create `tenant_agreements` table with RLS policies
- Create `tenant-agreements` private storage bucket

---

## Technical Notes

- Logo is imported as an ES6 module (`import bmcLogo from "@/assets/bmc-logo.png"`) matching the exact pattern used for `vehicleDiagramImage` in `document-package-generator.ts`
- `pdf.addImage(bmcLogo, "PNG", x, y, width, height)` embeds it into the PDF at the correct position
- The dialog is **blocking** — it renders via a state flag in `LoginRedirect` before the router navigates to the dashboard, so tenants cannot bypass it
- Storage downloads use a short-lived signed URL generated client-side via the Supabase storage SDK
- The `terms_version` is hardcoded as `"v1.0-2026"` for auditability
- IP is captured via `fetch("https://api.ipify.org?format=json")` as a lightweight best-effort audit field
