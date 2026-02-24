

## WhatsApp Communication Button for Client Table

### What This Does
Adds a WhatsApp button to each row in the Clients table. When clicked, a dropdown menu appears with these options:

1. **Open Chat** -- Opens a blank WhatsApp conversation with the client
2. **Send Reservation Info** -- Sends reservation details with a pre-filled message
3. **Send Invoice Info** -- Sends the latest invoice details
4. **Send Contract** -- Sends contract information

For clients with multiple active/confirmed reservations, a selection dialog will appear first so the tenant can pick which reservation's data to send.

### How It Works
This uses the existing `wa.me` click-to-chat approach (already implemented in `whatsapp-utils.ts`). No WhatsApp Business API is needed -- it simply opens WhatsApp Web/app with a pre-filled message containing the relevant details (reservation number, dates, amounts, etc.). The tenant can then manually attach any PDF documents if needed.

### Technical Details

**New Component: `src/components/clients/WhatsAppDropdown.tsx`**
- A dropdown menu component that receives a `Client` object
- Fetches reservations for that client (filtered to confirmed/active/completed)
- Fetches invoices and contracts linked to those reservations
- Renders a green WhatsApp icon button with a `DropdownMenu` containing the action options
- When "Open Chat" is clicked: opens `wa.me/{phone}` directly
- When a document action is clicked with multiple reservations: shows a small dialog/popover to pick a reservation first
- After reservation selection: composes a detailed pre-filled message with key info (reservation number, dates, vehicle, amounts) and opens WhatsApp
- For invoices: includes invoice number, total amount, payment status, and balance
- For contracts: includes contract number and reservation reference

**Modified: `src/pages/Clients.tsx`**
- Import the new `WhatsAppDropdown` component
- Add the WhatsApp button to the Actions column, next to Edit and Delete buttons
- Only shown when the client has a phone number

**Modified: `src/lib/whatsapp-utils.ts`**
- Add a new helper `openWhatsAppWithReservationSummary()` that composes a message with reservation details (dates, vehicle, pickup location, total)
- Add a new helper `openWhatsAppWithInvoiceSummary()` that composes a message with invoice details (number, amount, balance, status)

No database changes are needed -- this leverages existing data from the `reservations`, `invoices`, and `contracts` tables that are already fetched via existing hooks.

