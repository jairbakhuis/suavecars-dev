

## Split Email Attachments: Separate Invoice and Contract PDFs

### Overview
Currently, the reservation confirmation email sends a single PDF containing both the invoice (page 1) and contract (page 2). This change splits them into two separate PDF attachments, making it cleaner and more professional for customers.

### What Changes

**Email attachments will go from:**
- 1 attachment: `Rental-Documents-RES-XXX.pdf` (2 pages: invoice + contract)

**To:**
- Attachment 1: `Invoice-INV-XXX.pdf` (invoice only)
- Attachment 2: `Contract-CON-XXX.pdf` (contract with the tenant's dynamic template from Settings > Contract Template)

The email body itself stays the same -- only the attachments change.

### Technical Details

**Modified file: `supabase/functions/send-reservation-email/index.ts`**

1. **Split `generateDocumentPackagePDF` into two functions:**
   - `generateInvoicePDF(data)` -- generates just the invoice page (lines 228-516 of the current function) and returns base64
   - `generateContractPDF(data)` -- generates just the contract page using the tenant's dynamic template (lines 517-573) and returns base64

2. **Update the email sending section (around line 1147-1158):**
   - Instead of one attachment, send two:
   ```
   attachments: [
     { filename: `Invoice-${invoiceNumber}.pdf`, content: invoiceBase64 },
     { filename: `Contract-${contractNumber}.pdf`, content: contractBase64 },
   ]
   ```

3. **Update the email body text** (line 965):
   - Change "attached as a PDF" to "attached as separate PDF documents" to reflect two attachments

4. **Contract PDF uses the dynamic template:**
   - The contract template from Settings > Contract Template is already fetched and processed with `replaceContractPlaceholders` (lines 852-876)
   - The contract PDF will render this processed template with proper headings, the tenant's logo, and signature lines -- same as it does now on page 2, just as its own standalone document with a proper header

No database changes needed. No new files needed. The booking API (`booking-api/index.ts`) calls `send-reservation-email`, so the change applies to both admin-created and customer-created reservations automatically.

