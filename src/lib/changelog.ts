export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  changes: string[];
}

/**
 * Changelog entries — add new versions at the TOP of the array.
 * Each publish should get a new entry with plain-English descriptions.
 */
export const changelog: ChangelogEntry[] = [
  {
    version: "1.8",
    date: "2026-03-04",
    title: "Settlement PDF Improvements & Currency Fixes",
    changes: [
      "Fixed Caribbean Guilder (XCG) currency symbol — now displays 'cg' instead of 'ƒ' across all documents, emails, and the booking widget",
      "Settlement PDF 'Deductions' section renamed to 'Charges' — now always shows individual fuel and damage line items with amounts so the biller can see exactly what's owed, even when charges are not deducted from the deposit",
      "Added 'Total charges' summary line in the settlement breakdown when charges exist",
      "When no charges apply, the settlement now cleanly shows 'Charges: None' instead of listing each category separately",
      "Reduced vertical spacing in the settlement PDF for a tighter, more professional layout",
      "Fixed 'Net to Collect' calculation at vehicle return — now correctly includes all customer obligations (rental, fuel, damages) even when individual 'collect now' toggles are off; deferred charges are labeled accordingly",
      "Reservation wizard confirmation step now shows actual email recipients (To / CC) when a separate biller is configured",
      "Success message after sending documents now lists both the primary recipient and CC addresses",
    ],
  },
  {
    version: "1.7.5",
    date: "2026-03-04",
    title: "Separate Biller / Company Invoicing",
    changes: [
      "Added 'Biller' toggle on both public checkout and admin reservation wizard — allows specifying a separate billing company (name, email, address) for the reservation",
      "Invoice PDFs now show biller/company info in the 'Bill To' section when a separate biller is set, with the driver shown as 'Renter'",
      "Reservation confirmation and invoice emails are sent to both the client and the biller when a separate biller is configured",
      "Pickup and return inspection documents continue to be sent only to the client/driver",
      "Biller information is visible in the reservation details dialog under both the Reservation Details and Client Info tabs",
    ],
  },
  {
    version: "1.7.4",
    date: "2026-03-04",
    title: "Independent Fuel Charge Collection at Return",
    changes: [
      "Fuel charges are no longer automatically deducted from the security deposit at vehicle return — admins can now toggle 'Apply deposit to fuel charges' independently",
      "New default behavior: fuel charges are collected separately, allowing full deposit refund to credit card customers",
      "Added 'Apply deposit to fuel charges' toggle in the return payment step, visible when there is remaining deposit after damage allocation",
      "Toggling the damage deposit no longer auto-applies leftover deposit to fuel — each charge category is controlled independently",
    ],
  },
  {
    version: "1.7.3",
    date: "2026-03-04",
    title: "Zoho Export, Return Location Fix & Cleanup",
    changes: [
      "Added Zoho Books CSV export for both invoices and expenses — available alongside QuickBooks in the export dialogs",
      "Fixed return location address: selecting a different drop-off location (e.g. Hotel) now correctly shows an address input field, independent of the pickup location",
      "Invoice PDFs now display pickup and drop-off locations separately — hotel/address details only appear on the drop-off side",
      "Removed communication preference selector from the new reservation wizard — WhatsApp messaging is now handled via the Clients menu",
    ],
  },
  {
    version: "1.7.2",
    date: "2026-03-02",
    title: "Website Settings Now Live on Public Site",
    changes: [
      "Footer tagline and copyright text from Settings → Website now correctly appear on the public website",
      "Hero title, highlight word, and subtitle from Settings → Website are now used on the homepage instead of hardcoded defaults",
      "Hero background image uploads now render as a full-bleed background on the homepage hero section",
      "Booking search form now requires pickup and return dates before searching — prevents incomplete bookings",
      "Hotel/location address field is now mandatory on vehicle detail and checkout pages when required by the selected location",
    ],
  },
  {
    version: "1.7.1",
    date: "2026-02-28",
    title: "Reservation Deletion & Company Branding Fixes",
    changes: [
      "Fixed company name showing as 'Car Rental Company' instead of the tenant's business name on invoices and contracts",
      "Fixed dual currency not displaying on invoices — added fallback exchange rates when explicit settings are missing",
      "Unified admin invoice PDF with customer-facing template — now includes pickup/dropoff fees, downpayment bank details, and payment status display",
      "Reservation deletion now shows a detailed warning listing all related records (contracts, invoices, damage reports, extras, inspections) that will also be removed",
      "Added ON DELETE CASCADE to contracts, invoices, and damage reports — deleting a reservation now cleanly removes all associated data",
      "Dashboard and financial summaries now automatically refresh after reservation deletion to reflect updated totals",
    ],
  },
  {
    version: "1.7.0",
    date: "2026-02-28",
    title: "Invoice Fixes, Google Reviews & Website Terms",
    changes: [
      "Invoice table now shows per-invoice balances instead of reservation-level aggregates — each invoice row reflects its own paid amount and outstanding balance",
      "Tax amounts are now correctly displayed in the invoice edit dialog with a detailed financial breakdown (Subtotal, Tax, Discount, Total)",
      "Discount amounts are properly shown in the invoice edit dialog when present, with accurate total calculation",
      "Financial summary in the edit dialog now uses a clear breakdown layout for better readability",
      "New Google Review Link setting — tenants can add their Google review URL in Settings, which automatically appears in vehicle return emails and on the public website to encourage customer feedback",
      "Website Terms & Conditions — tenants can now choose to use the same terms as the contract template or write custom terms specifically for the public website",
    ],
  },
  {
    version: "1.6.0",
    date: "2026-02-28",
    title: "Deposit Settlements & Payment Tracking",
    changes: [
      "New Final Settlement system — upon vehicle return, the system automatically generates a settlement invoice consolidating all charges (damages, fuel) against the security deposit",
      "Deposit waterfall allocation: deposit is applied first to damage charges, then to fuel deficits, with any remaining balance calculated as a refund or amount to collect",
      "Admin users can independently toggle whether to apply the deposit to each charge category during the return process",
      "Settlement invoices are automatically marked as paid when the deposit fully covers all charges",
      "Settlements are excluded from revenue stats and dashboard income calculations to prevent double-counting with the original rental invoice",
      "Dedicated Settlements tab on the Invoices page — settlements are separated from regular invoices for clearer financial overview",
      "Settlement invoices now use a unique SET- prefix instead of INV- for easy identification",
      "Added Amount Paid field to the invoice edit dialog — manually record partial payments with automatic status sync",
      "Changing payment status to Paid automatically sets amount paid to the full total; Pending resets to zero",
      "Entering a custom amount automatically updates status: full amount → Paid, partial → Partial, zero → Pending",
    ],
  },
  {
    version: "1.5.1",
    date: "2026-02-24",
    title: "Contract Template Save Button",
    changes: [
      "Replaced auto-save on the Contract Template editor with a manual Save button — no more unwanted saves while editing",
      "Save button highlights when there are unsaved changes and shows 'Saved' when up to date",
    ],
  },
  {
    version: "1.5.0",
    date: "2026-02-24",
    title: "Email Attachments & Contract Deposit Fix",
    changes: [
      "Reservation confirmation emails now include 2 separate PDF attachments: Invoice and Contract (previously combined into one document)",
      "Contract PDF uses the tenant's custom contract template from Settings → Contract Template with all dynamic placeholders",
      "Fixed {deposit_amount} placeholder in contracts — now correctly shows the car model's deposit (e.g. €300) instead of always showing €0.00",
      "Deposit amount is sourced from the reservation's actual deposit value, falling back to global settings if not set",
    ],
  },
  {
    version: "1.4.0",
    date: "2026-02-24",
    title: "WhatsApp Client Communication",
    changes: [
      "Added WhatsApp button to the Clients table — quickly message any client directly from the admin panel",
      "WhatsApp dropdown menu with options: Open Chat, Send Reservation Info, Send Invoice Info, Send Contract",
      "Pre-filled messages include key details like reservation numbers, dates, vehicle info, amounts, and payment status",
      "Smart reservation selector — if a client has multiple active reservations, you choose which one to send info about",
    ],
  },
  {
    version: "1.3.0",
    date: "2026-02-24",
    title: "Location Hours, Fleet Category & UX Improvements",
    changes: [
      "Added opening and closing time settings per pickup/drop-off location — tenants can now set operating hours (e.g. Airport 07:00–20:00)",
      "Reservation time slots now filter available locations based on operating hours — customers and admins only see locations open at their selected time",
      "Added Category column to the Fleet vehicle table with sorting support",
      "Simplified config options — the confusing 'Value (system identifier)' field is now auto-generated from the display label",
      "Added recommended image dimensions (1200×750px) hint to car model upload to prevent pixelation",
      "Added tenant opening hours settings (weekdays, Saturday, Sunday) for display on the public website",
    ],
  },
  {
    version: "1.2.0",
    date: "2026-02-24",
    title: "Export & Accounting Tools",
    changes: [
      "Added invoice CSV export for QuickBooks Online — export all invoices for a selected date range with payment status and outstanding balances",
      "Added expense/bill CSV export from Fleet page — export maintenance, road tax, APK, and insurance costs for QuickBooks Online",
      "Supplier mapping for expenses: maintenance uses service provider, road tax defaults to Belastingdienst, APK uses inspection station, insurance uses provider",
      "Export dialogs include date range picker, format selector, and record count preview",
    ],
  },
  {
    version: "1.1.0",
    date: "2026-02-22",
    title: "Bug Fixes & Improvements",
    changes: [
      "Fixed currency conversion calculations — amounts now display correctly when converting between EUR, USD, and XCG",
      "Updated exchange rates to reflect current market values",
      "Added version changelog — you can now see what's new after each update",
      "Various stability improvements and bug fixes",
    ],
  },
];

export const CURRENT_VERSION = changelog[0]?.version ?? "0.0.0";
export const CHANGELOG_SEEN_KEY = "changelog_last_seen_version";

export function hasUnseenChangelog(): boolean {
  const lastSeen = localStorage.getItem(CHANGELOG_SEEN_KEY);
  return lastSeen !== CURRENT_VERSION;
}

export function markChangelogSeen(): void {
  localStorage.setItem(CHANGELOG_SEEN_KEY, CURRENT_VERSION);
}
