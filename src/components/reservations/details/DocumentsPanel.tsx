import { useState } from "react";
import { format } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useDocumentEvents, useInsertDocumentEvent, DocumentEventType } from "@/hooks/use-document-events";
import { viewDocument } from "@/lib/document-api";
import { supabase } from "@/integrations/supabase/client";
import { Reservation } from "@/hooks/use-reservations";
import { Contract } from "@/hooks/use-contracts";
import { FileText, Eye, Send, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface DocumentsPanelProps {
  reservation: Reservation;
  contract?: Contract;
}

const DOC_TYPE_LABELS: Record<string, string> = {
  contract: "Contract",
  invoice: "Invoice",
  pickup: "Pickup Document",
  return: "Return Document",
  settlement: "Final Settlement",
  signed_contract: "Signed Contract",
  damage: "Damage Report",
  merged: "Rental Package",
};

function getStatusLabel(event: { sent_at: string | null; sent_to_email: string | null; document_type: string; generated_at: string }) {
  const dateStr = format(new Date(event.sent_at || event.generated_at), "MMM d, yyyy");

  if (event.sent_at && event.sent_to_email) {
    return `Sent ${dateStr} to ${event.sent_to_email}`;
  }
  if (event.sent_at) {
    return `Sent ${dateStr}`;
  }
  if (event.document_type === "signed_contract") {
    return `Uploaded ${dateStr}`;
  }
  return `Generated ${dateStr}`;
}

export function DocumentsPanel({ reservation, contract }: DocumentsPanelProps) {
  const { data: events = [], isLoading } = useDocumentEvents(reservation.id);
  const insertEvent = useInsertDocumentEvent();
  const [resendDoc, setResendDoc] = useState<{ type: string; label: string } | null>(null);
  const [resendEmail, setResendEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);

  if (isLoading || events.length === 0) return null;

  const client = reservation.clients;

  const handleView = async (docType: string) => {
    if (docType === "signed_contract" && contract?.signed_document_url) {
      window.open(contract.signed_document_url, "_blank");
      return;
    }

    setViewing(docType);
    try {
      let documentType: "invoice" | "merged" | "contract" | "settlement" | "damage" = "contract";
      if (docType === "invoice") documentType = "invoice";
      else if (docType === "settlement") documentType = "settlement";
      else if (docType === "damage") documentType = "damage";
      else if (docType === "merged") documentType = "merged";

      await viewDocument({
        reservationId: reservation.id,
        contractId: contract?.id,
        documentType,
      });
    } catch (error) {
      console.error("Error viewing document:", error);
      toast.error("Failed to view document");
    } finally {
      setViewing(null);
    }
  };

  const handleResendClick = (docType: string) => {
    setResendEmail(client?.email || "");
    setResendDoc({ type: docType, label: DOC_TYPE_LABELS[docType] || docType });
  };

  const handleResendConfirm = async () => {
    if (!resendDoc || !resendEmail) return;

    setSending(true);
    try {
      const body: Record<string, string> = { reservationId: reservation.id };
      if (resendDoc.type !== "contract" && resendDoc.type !== "merged") {
        body.documentType = resendDoc.type;
      }
      body.recipientEmail = resendEmail;

      const { error } = await supabase.functions.invoke("send-reservation-email", { body });
      if (error) throw error;

      // Insert sent event
      await insertEvent.mutateAsync({
        reservationId: reservation.id,
        tenantId: reservation.tenant_id || "",
        documentType: resendDoc.type as DocumentEventType,
        sentAt: new Date().toISOString(),
        sentToEmail: resendEmail,
      });

      toast.success(`${resendDoc.label} sent to ${resendEmail}`);
      setResendDoc(null);
    } catch (error) {
      console.error("Error resending document:", error);
      toast.error("Failed to send document");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Card className="mt-4">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Documents
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {events.map((event) => (
              <div
                key={event.id}
                className="flex items-center justify-between gap-2 py-2 px-3 rounded-md bg-muted/50"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">
                    {DOC_TYPE_LABELS[event.document_type] || event.document_type}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {getStatusLabel(event)}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => handleView(event.document_type)}
                    disabled={viewing === event.document_type}
                  >
                    {viewing === event.document_type ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Eye className="h-3 w-3" />
                    )}
                    <span className="ml-1">View</span>
                  </Button>
                  {event.document_type !== "signed_contract" && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => handleResendClick(event.document_type)}
                    >
                      <Send className="h-3 w-3" />
                      <span className="ml-1">Resend</span>
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={!!resendDoc} onOpenChange={(open) => !open && setResendDoc(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Resend {resendDoc?.label}</AlertDialogTitle>
            <AlertDialogDescription>
              Send this document to the email address below.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-2">
            <Label htmlFor="resend-email">Recipient Email</Label>
            <Input
              id="resend-email"
              type="email"
              value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)}
              className="mt-1"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={sending}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleResendConfirm} disabled={sending || !resendEmail}>
              {sending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Send
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
