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

export type CommunicationPreference = "email" | "whatsapp" | "both";
