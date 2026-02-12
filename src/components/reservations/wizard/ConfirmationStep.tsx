import { useState } from "react";
import { useClients } from "@/hooks/use-clients";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle2, Mail, Loader2, Receipt, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { openWhatsAppWithDocument } from "@/lib/whatsapp-utils";
import { StepProps } from "./types";

export function ConfirmationStep({ state }: StepProps) {
  const { data: clients = [] } = useClients();
  const [email, setEmail] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  const client = clients.find((c) => c.id === state.client_id);

  // Pre-fill email from client if available
  const clientEmail = client?.email || "";
  const displayEmail = email || clientEmail;

  const handleSendEmail = async () => {
    const emailToSend = email || clientEmail;
    
    if (!emailToSend) {
      toast.error("Please enter an email address");
      return;
    }

    if (!state.reservationId || !state.contractId) {
      toast.error("Reservation or contract not found");
      return;
    }

    setIsSending(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-reservation-email", {
        body: {
          reservationId: state.reservationId,
          contractId: state.contractId,
          recipientEmail: emailToSend,
        },
      });

      if (error) throw error;

      toast.success("Email sent successfully!");
      setEmailSent(true);
    } catch (error: any) {
      console.error("Failed to send email:", error);
      toast.error(error.message || "Failed to send email. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Success Message */}
      <div className="text-center py-8">
        <div className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/30 mb-4">
          <CheckCircle2 className="h-8 w-8 text-green-600 dark:text-green-400" />
        </div>
        <h2 className="text-2xl font-bold">Reservation Created!</h2>
        <p className="text-muted-foreground mt-2">
          The reservation, contract, and invoice have been successfully created.
        </p>
      </div>

      {/* Reference Numbers */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Reservation Number</CardDescription>
            <CardTitle className="text-xl font-mono">
              {state.reservationNumber || "—"}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Contract Number</CardDescription>
            <CardTitle className="text-xl font-mono">
              {state.contractNumber || "—"}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1">
              <Receipt className="h-3 w-3" />
              Invoice Number
            </CardDescription>
            <CardTitle className="text-xl font-mono">
              {state.invoiceNumber || "—"}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Email Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            Send Rental Documents
          </CardTitle>
          <CardDescription>
            Send the invoice and contract documents to the client
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!emailSent ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="email">Client Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="Enter email address"
                  value={displayEmail}
                  onChange={(e) => setEmail(e.target.value)}
                />
                {clientEmail && !email && (
                  <p className="text-xs text-muted-foreground">
                    Pre-filled from client profile. Edit if needed.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={handleSendEmail}
                  disabled={isSending || !displayEmail}
                  className="flex-1"
                >
                  {isSending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Mail className="mr-2 h-4 w-4" />
                      Send via Email
                    </>
                  )}
                </Button>
                {client?.phone && (
                  <Button
                    variant="outline"
                    className="flex-1 border-green-500 text-green-700 hover:bg-green-50"
                    onClick={() => {
                      openWhatsAppWithDocument(
                        client.phone,
                        `${client.first_name} ${client.last_name}`,
                        "reservation",
                        state.reservationNumber || undefined
                      );
                      toast.success("WhatsApp opened — please attach the documents manually");
                    }}
                  >
                    <MessageCircle className="mr-2 h-4 w-4" />
                    Send via WhatsApp
                  </Button>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-3 rounded-lg bg-green-50 dark:bg-green-900/20 p-4 text-green-700 dark:text-green-300">
              <CheckCircle2 className="h-5 w-5" />
              <div>
                <p className="font-medium">Documents sent successfully!</p>
                <p className="text-sm opacity-80">
                  Sent to: {email || clientEmail}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Additional Actions */}
      <div className="text-center text-sm text-muted-foreground">
        <p>You can close this dialog to return to the reservations list.</p>
      </div>
    </div>
  );
}
