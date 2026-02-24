import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MessageCircle, Send, FileText, Receipt, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Client } from "@/hooks/use-clients";
import { useReservations, Reservation } from "@/hooks/use-reservations";
import { useInvoices, Invoice } from "@/hooks/use-invoices";
import { useContracts, Contract } from "@/hooks/use-contracts";
import {
  openWhatsApp,
  openWhatsAppWithReservationSummary,
  openWhatsAppWithInvoiceSummary,
  openWhatsAppWithContractSummary,
} from "@/lib/whatsapp-utils";
import { format } from "date-fns";

interface WhatsAppDropdownProps {
  client: Client;
}

type ActionType = "reservation" | "invoice" | "contract";

export function WhatsAppDropdown({ client }: WhatsAppDropdownProps) {
  const { t } = useTranslation();
  const { data: allReservations = [] } = useReservations();
  const { data: allInvoices = [] } = useInvoices();
  const { data: allContracts = [] } = useContracts();

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<ActionType | null>(null);

  const clientName = `${client.first_name} ${client.last_name}`;

  const clientReservations = allReservations.filter(
    (r) => r.client_id === client.id && ["confirmed", "active", "completed"].includes(r.status)
  );

  const clientInvoices = allInvoices.filter((i) => i.client_id === client.id);
  const clientContracts = allContracts.filter((c) =>
    clientReservations.some((r) => r.id === c.reservation_id)
  );

  const handleOpenChat = (e: React.MouseEvent) => {
    e.stopPropagation();
    openWhatsApp(client.phone, `Hi ${clientName}`);
  };

  const handleAction = (e: React.MouseEvent, action: ActionType) => {
    e.stopPropagation();
    if (clientReservations.length === 0) return;
    if (clientReservations.length === 1) {
      executeAction(action, clientReservations[0]);
    } else {
      setPendingAction(action);
      setPickerOpen(true);
    }
  };

  const executeAction = (action: ActionType, reservation: Reservation) => {
    const vehicleName = reservation.vehicles
      ? `${(reservation.vehicles as any).car_models?.brand ?? ""} ${(reservation.vehicles as any).car_models?.model ?? ""}`.trim()
      : undefined;
    const pickupLocation = reservation.pickup_location?.name;

    if (action === "reservation") {
      openWhatsAppWithReservationSummary(client.phone, clientName, {
        reservation_number: reservation.reservation_number,
        start_date: reservation.start_date,
        end_date: reservation.end_date,
        total_amount: reservation.total_amount,
        daily_rate: reservation.daily_rate,
        status: reservation.status,
        vehicleName,
        pickupLocation,
      });
    } else if (action === "invoice") {
      const invoice = clientInvoices.find((i) => i.reservation_id === reservation.id);
      if (invoice) {
        openWhatsAppWithInvoiceSummary(client.phone, clientName, {
          invoice_number: invoice.invoice_number,
          total_amount: invoice.total_amount,
          amount_paid: invoice.amount_paid,
          payment_status: invoice.payment_status,
        });
      } else {
        openWhatsApp(client.phone, `Hi ${clientName}, regarding reservation ${reservation.reservation_number} — no invoice has been generated yet.`);
      }
    } else if (action === "contract") {
      const contract = clientContracts.find((c) => c.reservation_id === reservation.id);
      if (contract) {
        openWhatsAppWithContractSummary(client.phone, clientName, {
          contract_number: contract.contract_number,
          reservation_number: reservation.reservation_number,
          signed_at: contract.signed_at,
        });
      } else {
        openWhatsApp(client.phone, `Hi ${clientName}, regarding reservation ${reservation.reservation_number} — no contract has been created yet.`);
      }
    }
    setPickerOpen(false);
    setPendingAction(null);
  };

  const getVehicleLabel = (r: Reservation) => {
    const v = r.vehicles as any;
    const model = v?.car_models ? `${v.car_models.brand} ${v.car_models.model}` : "";
    return `${r.reservation_number} — ${model} (${format(new Date(r.start_date), "dd/MM/yyyy")})`;
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="text-green-600 hover:text-green-700 hover:bg-green-50"
            onClick={(e) => e.stopPropagation()}
          >
            <MessageCircle className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="z-50 bg-popover">
          <DropdownMenuItem onClick={handleOpenChat}>
            <Send className="mr-2 h-4 w-4" />
            {t("whatsapp.openChat", "Open Chat")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={(e) => handleAction(e, "reservation")}
            disabled={clientReservations.length === 0}
          >
            <FileText className="mr-2 h-4 w-4" />
            {t("whatsapp.sendReservation", "Send Reservation Info")}
            {clientReservations.length > 1 && <ChevronRight className="ml-auto h-4 w-4" />}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={(e) => handleAction(e, "invoice")}
            disabled={clientReservations.length === 0}
          >
            <Receipt className="mr-2 h-4 w-4" />
            {t("whatsapp.sendInvoice", "Send Invoice Info")}
            {clientReservations.length > 1 && <ChevronRight className="ml-auto h-4 w-4" />}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={(e) => handleAction(e, "contract")}
            disabled={clientReservations.length === 0}
          >
            <FileText className="mr-2 h-4 w-4" />
            {t("whatsapp.sendContract", "Send Contract Info")}
            {clientReservations.length > 1 && <ChevronRight className="ml-auto h-4 w-4" />}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={pickerOpen} onOpenChange={(open) => { if (!open) { setPickerOpen(false); setPendingAction(null); } }}>
        <DialogContent className="sm:max-w-md" onClick={(e) => e.stopPropagation()}>
          <DialogHeader>
            <DialogTitle>{t("whatsapp.selectReservation", "Select Reservation")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {clientReservations.map((r) => (
              <Button
                key={r.id}
                variant="outline"
                className="w-full justify-start text-left"
                onClick={() => pendingAction && executeAction(pendingAction, r)}
              >
                {getVehicleLabel(r)}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
