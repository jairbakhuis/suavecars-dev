

## Current State

There are **3 separate phone/WhatsApp fields** across admin settings:
1. **General Settings** → "WhatsApp Number" (`whatsapp_number`) — plain text input
2. **Website Settings** → Social Media → "WhatsApp Number" (`social_whatsapp`) — plain text input
3. **Website Settings** → Contact Information → "Phone" (`business_phone`) — plain text input

## Plan

### 1. Consolidate to single phone field in General Settings
- Replace the plain `<Input>` in the WhatsApp Settings card (`GeneralSettingsTab.tsx`) with the existing `<PhoneInput>` component (country picker + number)
- This ensures correct international format for WhatsApp
- The saved setting key remains `whatsapp_number`

### 2. Remove duplicate phone fields from Website Settings
- Remove the `social_whatsapp` field from the Social Media card in `WebsiteSettingsTab.tsx`
- Remove the `business_phone` field from the Contact Information card in `WebsiteSettingsTab.tsx`
- Update `PublicLayout.tsx` and `InvoiceDetailsDialog.tsx` to read from `whatsapp_number` instead of `business_phone`

### 3. Add WhatsApp button toggle in Website Settings
- Add a new toggle `whatsapp_button_enabled` in Website Settings
- Label: "Show WhatsApp Button" with description about the floating chat button

### 4. Create floating WhatsApp button on public website
- Create a new `FloatingWhatsAppButton` component
- Renders a fixed-position green WhatsApp icon button (bottom-right corner)
- Links to `https://wa.me/<cleaned_whatsapp_number>` opening in new tab
- Only renders when `whatsapp_button_enabled` is `"true"` and `whatsapp_number` is set
- Add this component to `PublicLayout.tsx`

### Files to modify
- `src/components/settings/GeneralSettingsTab.tsx` — swap Input for PhoneInput
- `src/components/settings/WebsiteSettingsTab.tsx` — remove `social_whatsapp` and `business_phone` fields, add toggle
- `src/components/layout/PublicLayout.tsx` — use `whatsapp_number`, add FloatingWhatsAppButton
- `src/components/invoices/InvoiceDetailsDialog.tsx` — use `whatsapp_number` for phone
- New file: `src/components/public/FloatingWhatsAppButton.tsx`

