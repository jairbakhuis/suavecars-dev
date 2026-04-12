import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/ui/status-badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Reservation, useReservation } from "@/hooks/use-reservations";
import { useContracts } from "@/hooks/use-contracts";
import { ReservationDetailsTab } from "./details/ReservationDetailsTab";
import { ClientInfoTab } from "./details/ClientInfoTab";
import { ContractTab } from "./details/ContractTab";
import { CommunicationTab } from "./details/CommunicationTab";
import { DocumentsPanel } from "./details/DocumentsPanel";

interface ReservationDetailsDialogProps {
  reservation: Reservation | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ReservationDetailsDialog({
  reservation: initialReservation,
  open,
  onOpenChange,
}: ReservationDetailsDialogProps) {
  const queryClient = useQueryClient();
  const { data: contracts = [] } = useContracts();

  // Fetch live reservation data so edits are reflected immediately
  const { data: liveReservation } = useReservation(initialReservation?.id || "");
  const reservation = liveReservation || initialReservation;

  // Mark viewed_at when dialog opens for the first time
  useEffect(() => {
    if (open && reservation && !reservation.viewed_at) {
      supabase
        .from("reservations")
        .update({ viewed_at: new Date().toISOString() } as any)
        .eq("id", reservation.id)
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ["reservations"] });
        });
    }
  }, [open, reservation?.id, reservation?.viewed_at, queryClient]);

  if (!reservation) return null;

  const contract = contracts.find((c) => c.reservation_id === reservation.id);
  const client = reservation.clients;

  const handleUpdate = () => {
    queryClient.invalidateQueries({ queryKey: ["reservations"] });
    queryClient.invalidateQueries({ queryKey: ["reservations", reservation.id] });
    queryClient.invalidateQueries({ queryKey: ["clients"] });
    queryClient.invalidateQueries({ queryKey: ["vehicles"] });
    queryClient.invalidateQueries({ queryKey: ["reservation-extras"] });
    queryClient.invalidateQueries({ queryKey: ["invoices"] });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="text-xl">
              Reservation {reservation.reservation_number}
            </DialogTitle>
            <StatusBadge variant={reservation.status} className="ml-2">
              {reservation.status}
            </StatusBadge>
          </div>
        </DialogHeader>

        <Tabs defaultValue="details" className="w-full">
          <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4">
            <TabsTrigger value="details">Details & Pricing</TabsTrigger>
            <TabsTrigger value="client">Client</TabsTrigger>
            <TabsTrigger value="contract">Contract</TabsTrigger>
            <TabsTrigger value="communication">Communication</TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="mt-4">
            <ReservationDetailsTab reservation={reservation} onUpdate={handleUpdate} />
          </TabsContent>

          <TabsContent value="client" className="mt-4">
            <ClientInfoTab client={client} reservation={reservation} onUpdate={handleUpdate} />
          </TabsContent>

          <TabsContent value="contract" className="mt-4">
            <ContractTab contract={contract} reservation={reservation} />
          </TabsContent>

          <TabsContent value="communication" className="mt-4">
            <CommunicationTab reservationId={reservation.id} client={client} reservation={reservation} />
          </TabsContent>
        </Tabs>

        <DocumentsPanel reservation={reservation} contract={contract} />
      </DialogContent>
    </Dialog>
  );
}
