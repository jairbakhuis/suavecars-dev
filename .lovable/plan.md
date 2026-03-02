

## Plan: Tenant Signature Upload & Contract Placeholder

### What we're building

1. **Signature upload setting** in the General Settings tab where tenants can upload their company/owner signature image (transparent PNG recommended)
2. **New placeholder `{company_signature}`** available in the contract template editor, so tenants can position it wherever they want in the contract
3. **PDF rendering support** for the signature placeholder — when the contract PDF is generated, the placeholder is replaced with the actual signature image embedded in the PDF

### Technical approach

#### 1. Signature upload in GeneralSettingsTab
- Add a new "Company Signature" card section (similar to the existing logo upload)
- Upload to `website-assets` storage bucket with filename like `signature-{timestamp}.png`
- Save the URL as business setting key `company_signature_url`
- Show preview of uploaded signature, with remove button
- Add guidance text: "Upload a signature with transparent background (PNG recommended)"

#### 2. Add placeholder to ContractTemplateTab
- Add `{company_signature}` to `AVAILABLE_PLACEHOLDERS` array with description "Company/owner signature image"
- Update the default template's signature section to include `{company_signature}` instead of the underscores for the company line
- Update `getPreviewText` sample data to show "[Company Signature]" as preview text

#### 3. Update contract-template.ts
- Add `companySignatureUrl?: string` to the `ContractData` interface
- In `processContractTemplate`, replace `{company_signature}` with a special marker like `__COMPANY_SIG_IMG__` that the PDF renderer can detect

#### 4. Update pdf-html-renderer.ts
- Modify `renderHtmlToPdf` to detect the `__COMPANY_SIG_IMG__` marker in text blocks
- When found, fetch the signature image URL, convert to base64, and embed it using `pdf.addImage()` at the current Y position
- Handle transparent PNGs properly (use PNG format in addImage)

#### 5. Update all callers that build ContractData
- **ContractTab.tsx** — pass `companySignatureUrl` from business settings
- **ReservationDocumentsCard.tsx** — same
- **send-reservation-email edge function** — fetch `company_signature_url` from business_settings and pass it through to the contract PDF generator
- **ContractPreviewStep.tsx** (wizard) — pass signature URL

#### 6. Update invoice-pdf-generator.ts
- The merged PDF generator that renders the contract section needs to support the signature image marker
- Pass signature URL through `ContractData` and handle in the rendering pipeline

### Files to modify
- `src/components/settings/GeneralSettingsTab.tsx` — add signature upload UI
- `src/components/settings/ContractTemplateTab.tsx` — add placeholder
- `src/lib/contract-template.ts` — add field to interface, handle in placeholder replacement
- `src/lib/pdf-html-renderer.ts` — render signature image in PDF
- `src/components/reservations/details/ContractTab.tsx` — pass signature URL
- `src/components/clients/ReservationDocumentsCard.tsx` — pass signature URL
- `src/components/reservations/wizard/ContractPreviewStep.tsx` — pass signature URL
- `src/lib/invoice-pdf-generator.ts` — pass through to contract rendering
- `supabase/functions/send-reservation-email/index.ts` — fetch and use signature URL

