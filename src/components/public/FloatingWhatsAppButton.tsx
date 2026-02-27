import { MessageCircle } from "lucide-react";

interface FloatingWhatsAppButtonProps {
  settings: Array<{ key: string; value: string }>;
}

export function FloatingWhatsAppButton({ settings }: FloatingWhatsAppButtonProps) {
  const getSetting = (key: string) => settings.find((s) => s.key === key)?.value || "";

  const enabled = getSetting("whatsapp_button_enabled") === "true";
  const whatsappNumber = getSetting("whatsapp_number");

  if (!enabled || !whatsappNumber) return null;

  const cleanedNumber = whatsappNumber.replace(/\D/g, "");
  const whatsappUrl = `https://wa.me/${cleanedNumber}`;

  return (
    <a
      href={whatsappUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition-transform hover:scale-110 active:scale-95"
      style={{ backgroundColor: "#25D366" }}
      aria-label="Chat on WhatsApp"
    >
      <MessageCircle className="h-7 w-7 text-white" />
    </a>
  );
}
