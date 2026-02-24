/**
 * WhatsApp utility functions for click-to-send messaging
 */

/**
 * Clean phone number to international format for wa.me links
 * Removes spaces, dashes, parentheses, and ensures + prefix
 */
export function cleanPhoneForWhatsApp(phone: string): string {
  // Remove all non-digit characters except leading +
  let cleaned = phone.replace(/[^\d+]/g, "");
  // Remove leading + if present, wa.me doesn't need it
  if (cleaned.startsWith("+")) {
    cleaned = cleaned.substring(1);
  }
  return cleaned;
}

/**
 * Generate a WhatsApp link with pre-filled message
 */
export function generateWhatsAppLink(phone: string, message: string): string {
  const cleanedPhone = cleanPhoneForWhatsApp(phone);
  return `https://wa.me/${cleanedPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Open WhatsApp with a pre-filled message in a new tab
 */
export function openWhatsApp(phone: string, message: string): void {
  const link = generateWhatsAppLink(phone, message);
  window.open(link, "_blank");
}

/**
 * Open WhatsApp with a document-related message
 */
export function openWhatsAppWithDocument(
  phone: string,
  clientName: string,
  documentType: "reservation" | "contract" | "invoice" | "pickup_report" | "return_report" | "damage_invoice",
  reservationNumber?: string
): void {
  const docLabels: Record<string, string> = {
    reservation: "reservation confirmation",
    contract: "rental contract",
    invoice: "invoice",
    pickup_report: "pickup inspection report",
    return_report: "return inspection report",
    damage_invoice: "damage invoice",
  };

  const label = docLabels[documentType] || "document";
  const refText = reservationNumber ? ` (Ref: ${reservationNumber})` : "";
  
  const message = `Hi ${clientName}, here is your ${label}${refText}. Please find the document attached. If you have any questions, feel free to reply to this message.`;
  
  openWhatsApp(phone, message);
}

/**
 * Open WhatsApp with a custom message
 */
export function openWhatsAppCustom(
  phone: string,
  clientName: string,
  subject: string,
  body: string
): void {
  const message = `Hi ${clientName},\n\n${body}`;
  openWhatsApp(phone, message);
}

/**
 * Open WhatsApp with a reservation summary message
 */
export function openWhatsAppWithReservationSummary(
  phone: string,
  clientName: string,
  reservation: {
    reservation_number: string;
    start_date: string;
    end_date: string;
    total_amount: number;
    daily_rate: number;
    status: string;
    vehicleName?: string;
    pickupLocation?: string;
  }
): void {
  const lines = [
    `Hi ${clientName},`,
    ``,
    `Here are your reservation details:`,
    `📋 Reservation: ${reservation.reservation_number}`,
    `📅 Period: ${new Date(reservation.start_date).toLocaleDateString()} - ${new Date(reservation.end_date).toLocaleDateString()}`,
  ];
  if (reservation.vehicleName) lines.push(`🚗 Vehicle: ${reservation.vehicleName}`);
  if (reservation.pickupLocation) lines.push(`📍 Pickup: ${reservation.pickupLocation}`);
  lines.push(`💰 Daily Rate: ${reservation.daily_rate.toFixed(2)}`);
  lines.push(`💰 Total: ${reservation.total_amount.toFixed(2)}`);
  lines.push(`📊 Status: ${reservation.status}`);
  lines.push(``);
  lines.push(`If you have any questions, feel free to reply.`);

  openWhatsApp(phone, lines.join("\n"));
}

/**
 * Open WhatsApp with an invoice summary message
 */
export function openWhatsAppWithInvoiceSummary(
  phone: string,
  clientName: string,
  invoice: {
    invoice_number: string;
    total_amount: number;
    amount_paid: number | null;
    payment_status: string;
  }
): void {
  const balance = Math.max(0, invoice.total_amount - (invoice.amount_paid || 0));
  const lines = [
    `Hi ${clientName},`,
    ``,
    `Here are your invoice details:`,
    `📄 Invoice: ${invoice.invoice_number}`,
    `💰 Total: ${invoice.total_amount.toFixed(2)}`,
    `💳 Paid: ${(invoice.amount_paid || 0).toFixed(2)}`,
    `📊 Balance: ${balance.toFixed(2)}`,
    `📊 Status: ${invoice.payment_status}`,
    ``,
    `If you have any questions, feel free to reply.`,
  ];

  openWhatsApp(phone, lines.join("\n"));
}

/**
 * Open WhatsApp with a contract summary message
 */
export function openWhatsAppWithContractSummary(
  phone: string,
  clientName: string,
  contract: {
    contract_number: string;
    reservation_number?: string;
    signed_at: string | null;
  }
): void {
  const lines = [
    `Hi ${clientName},`,
    ``,
    `Here are your contract details:`,
    `📄 Contract: ${contract.contract_number}`,
  ];
  if (contract.reservation_number) lines.push(`📋 Reservation: ${contract.reservation_number}`);
  lines.push(`✍️ Status: ${contract.signed_at ? "Signed" : "Pending signature"}`);
  lines.push(``);
  lines.push(`If you have any questions, feel free to reply.`);

  openWhatsApp(phone, lines.join("\n"));
}

export type CommunicationPreference = "email" | "whatsapp" | "both";
