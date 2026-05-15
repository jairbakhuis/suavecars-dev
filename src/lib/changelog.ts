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
    version: "2.7.0",
    date: "2026-05-15",
    title: "Public Website Controls & Booking Source Tracking",
    changes: [
      "Luggage capacity now shown on the public customer website — both on the vehicle list and vehicle detail pages",
      "New 'Hide from website' toggle on each vehicle — hidden cars never appear on the public site or booking widget, and don't count toward availability for customers (they remain fully visible and counted in the admin)",
      "Demo placeholder vehicles are no longer shown on the public website",
      "Public booking API now correctly returns prices in EUR instead of USD",
      "Reservation source tracking — bookings made through the public website now show a blue 'WEBSITE' badge in the admin reservations list, so you can instantly tell self-service bookings apart from admin-created ones",
    ],
  },
  {
    version: "2.6.0",
    date: "2026-03-23",
    title: "Discount-Based Pricing & Invoice Subtotal Fix",
    changes: [
      "Replaced fixed weekly/monthly rates with discount percentages — vehicles now use weekly and monthly discount % fields that automatically apply based on rental duration",
      "New pricing calculation — rentals of 7–29 days apply the weekly discount, 30+ days apply the monthly discount, with clear tier labels shown in all price breakdowns",
      "Vehicle form updated — weekly and monthly rate fields replaced with discount percentage inputs, with live preview of calculated totals",
      "One-time migration prompt — existing tenants see a modal on login to review and update their vehicle discount percentages",
      "Invoice subtotal fix — invoices now correctly show the gross subtotal before discounts, then the discount amount, then the final total",
      "Demo phone numbers — placeholder phone numbers added for demo clients missing contact info",
      "Date of birth display — removed time portion (00:00) from date of birth on invoices and documents",
    ],
  },
  {
    version: "2.5.0",
    date: "2026-03-14",
    title: "Tax-Inclusive Display Breakdown & Invoice Fixes",
    changes: [
      "Tax-inclusive pricing breakdown — invoices, PDFs, and booking summaries now show line items at their ex-tax amount, followed by 'Subtotal (excl. tax)', 'Tax (X%)', and 'Total (incl. tax)' for tenants with inclusive rates",
      "Zoho Books sync updated — invoices are now sent with ex-tax line items and is_inclusive_tax: false, allowing Zoho to calculate tax on top for consistent totals",
      "Zoho CSV export updated — the Is Inclusive Tax flag is now correctly set based on the tenant's tax configuration",
      "Recalculate Tax button is now always available on invoice details — allows correcting historical invoices with wrong tax splits, not just those missing tax",
      "Settlement invoice tax breakdown — settlement charges parsed from notes now include safe numeric validation before applying tax extraction",
      "Fixed logo upload for staff users — PNG logos uploaded by non-owner staff members now correctly apply across all PDFs and emails",
    ],
  },
  {
    version: "2.4.0",
    date: "2026-03-13",
    title: "Zoho Books Live Sync & Invoice Fixes",
    changes: [
      "New Zoho Books API integration — invoices are now synced in real-time to Zoho Books when created or updated, replacing manual CSV exports",
      "Automatic contact sync — clients are pushed to Zoho as contacts (with email deduplication) before invoice sync",
      "Payment recording — when an invoice is marked as paid, the payment is automatically recorded in Zoho Books with the correct payment method and date",
      "Bulk sync — new 'Sync All Unsynced Invoices' action in Settings → Integrations to push all pending invoices at once (respects Zoho rate limits)",
      "Zoho invoice number cross-reference — the auto-generated Zoho invoice number (e.g. INV-0001) is now stored and displayed in the invoice details for easy cross-referencing",
      "Fixed Zoho auto-numbering conflict — invoices no longer fail to sync when Zoho has auto-numbering enabled (error 4097)",
      "Fixed Zoho update rejection — updates to already-synced invoices now include a reason field required by Zoho for sent invoices (error 110701)",
      "Fixed Zoho payment authorization — invoices are now marked as 'Sent' in Zoho before recording payments, preventing 'not authorized' errors on draft invoices",
      "Configurable Zoho export currency — platform admins can set the export currency per tenant, with automatic conversion using configured exchange rates",
      "Sync status tracking — each invoice shows its Zoho sync state (pending, synced, failed) with error details and manual retry option",
      "Fixed invoice tax recalculation — tax is now correctly added to or extracted from the subtotal based on the tenant's 'Rates include tax' setting",
      "Invoice due date defaults to 30 days from creation when not explicitly set",
      "Test Connection button in Settings → Integrations to verify Zoho Books connectivity before syncing",
    ],
  },
  {
    version: "2.3.3",
    date: "2026-03-11",
    title: "Invoice Paid Date & Zoho Export Improvements",
    changes: [
      "Added paid_date tracking on invoices — automatically set when payments are registered during pickup, return, or checkout flows",
      "Admins can choose 'Paid Today' or 'Enter Date' when manually marking an invoice as paid",
      "Paid date is now included in the invoice PDF and invoice detail view",
      "Zoho Books export now includes a 'Payment Date' column in DD/MM/YYYY format",
      "Corrected invoice detection during export: modified invoices are flagged and excluded from the export with a copyable summary for manual Zoho updates",
      "New 'Export Status' column on the invoice list with filtering by never exported, exported, or modified since export",
      "Added 'Mark as manually updated' action on flagged invoices to clear export warnings",
    ],
  },
  {
    version: "2.3.2",
    date: "2026-03-09",
    title: "Reservation Deletion Cache Fix",
    changes: [
      "Deleting or updating reservations now immediately refreshes all dashboard and analytics data, including revenue, bookings, and overview tabs",
      "Fixed issue where deleted reservations still showed revenue on the dashboard due to stale cached data",
    ],
  },
  {
    version: "2.3.1",
    date: "2026-03-09",
    title: "Revenue & Analytics Cache Fixes",
    changes: [
      "Dashboard and analytics revenue figures now update immediately when invoices are created, edited, or deleted — no more stale totals after removing test invoices",
      "Invoice mutations (create, update, delete) now invalidate all related analytics caches so overview, revenue, comparison, and bookings tabs reflect the latest data",
    ],
  },
  {
    version: "2.3",
    date: "2026-03-08",
    title: "Stripe Connect & Analytics Add-on",
    changes: [
      "New Stripe Connect integration — connect your Stripe account directly from the Payments settings tab to accept online payments",
      "Stripe onboarding flow with automatic account creation, verification, and status tracking",
      "Disconnect and reconnect Stripe at any time from the Payments settings",
      "Real-time Stripe account status display showing charges enabled, payouts enabled, and onboarding completion",
      "Analytics is now a premium add-on — tenants without analytics enabled see a preview with dummy data and an upgrade prompt",
      "Platform admins can toggle analytics on/off per tenant from the tenant details dialog",
    ],
  },
  {
    version: "2.2",
    date: "2026-03-08",
    title: "Customer Fuel Exceptions & Extras Pricing Fixes",
    changes: [
      "New Fuel Exception type for customer exceptions — waive fuel charges entirely or set a tolerance threshold (e.g. allow up to 2/8 tank difference without charging)",
      "Two fuel exception modes: 'Free Fuel' (never charge for any fuel difference) and 'Fuel Tolerance' (only charge when deficit exceeds the configured threshold)",
      "Fuel exceptions are automatically applied during vehicle return — the return payment step shows savings and special pricing labels",
      "Fixed extras pricing in reservation wizard — customer exceptions (free, custom price, discount) now correctly apply to the total instead of only showing the label",
      "Exception details (original price, savings, exception type) are now persisted on reservation extras for audit and reporting",
    ],
  },
  {
    version: "2.1",
    date: "2026-03-08",
    title: "Vehicle Sales, Inclusive Tax PDFs & Invoice Deposit Fixes",
    changes: [
      "New 'Sold' vehicle status — mark vehicles as sold with a sale amount that counts toward vehicle income on the dashboard",
      "Sold vehicles are automatically excluded from availability and bookings",
      "Invoice PDFs now correctly handle inclusive tax — totals no longer double-count tax when 'Rates include tax' is enabled",
      "Inclusive tax PDFs show an informational 'Incl. Tax' line instead of adding tax to the subtotal",
      "Damage and fuel invoices now correctly set the amount paid to the deposit-applied amount when the deposit covers the charges",
      "Payment status is automatically set to 'Paid' or 'Partial' based on how much of the deposit was applied",
    ],
  },
  {
    version: "2.0",
    date: "2026-03-04",
    title: "Pickup & Drop-off Times Everywhere + Availability Refinements",
    changes: [
      "Pickup and drop-off times are now displayed on all PDFs — rental contracts, invoices, pickup inspections, and document packages",
      "Reservation detail page in admin now shows exact pickup and return times alongside dates",
      "Confirmation emails sent to clients now include the pickup and drop-off times",
      "Improved vehicle availability logic — changing pickup or return time in the admin wizard now correctly recalculates available vehicles",
      "Zero-buffer support — when no operational buffer is configured, vehicles become available immediately after the previous drop-off time",
    ],
  },
  {
    version: "1.9",
    date: "2026-03-04",
    title: "Automated Client Reminders & Return Extra Charges",
    changes: [
      "New Communication settings tab — tenants can now configure automated email reminders sent to clients before pickup or dropoff",
      "Flexible reminder timing — set reminders in hours or days before the event, with customizable email templates using placeholders like {{client_name}}, {{vehicle}}, and {{location}}",
      "Manual reminder sending — admins can trigger any configured reminder directly from the client details dialog for a specific reservation",
      "Automated delivery — a background process checks every 15 minutes for due reminders and sends them automatically, with built-in duplicate prevention",
      "Extra charges at vehicle return — tenants can now add ad-hoc charges (cleaning fees, late fees, etc.) during the return process, which appear as individual line items in the Final Settlement PDF",
      "New onboarding step — the setup guide now includes a Communication step to help new tenants configure their client reminders",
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
