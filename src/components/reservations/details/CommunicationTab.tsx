import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { supabase } from "@/integrations/supabase/client";
import { Client } from "@/hooks/use-clients";
import { Reservation } from "@/hooks/use-reservations";
import { FileText, Loader2, Mail, MessageCircle, Send } from "lucide-react";
import { toast } from "sonner";
import {
  openWhatsAppCustom,
  openWhatsAppWithDocument,
  type CommunicationPreference,
} from "@/lib/whatsapp-utils";

interface CommunicationTabProps {
  reservationId: string;
  client: Client | undefined;
  reservation: Reservation;
}

export function CommunicationTab({ reservationId, client, reservation }: CommunicationTabProps) {
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [sendingContract, setSendingContract] = useState(false);

  const preference = (reservation.communication_preference || client?.communication_preference || "email") as CommunicationPreference;
  const clientName = client ? `${client.first_name} ${client.last_name}` : "";

  const handleSendEmail = async () => {
    if (!client?.email) {
      toast.error("Client has no email address");
      return;
    }
    if (!emailSubject.trim() || !emailBody.trim()) {
      toast.error("Please enter subject and message");
      return;
    }

    setSendingEmail(true);
    try {
      const { error } = await supabase.functions.invoke("send-reservation-email", {
        body: {
          reservationId,
          customEmail: {
            to: client.email,
            subject: emailSubject,
            body: emailBody,
          },
        },
      });

      if (error) throw error;
      toast.success("Email sent successfully");
      setEmailSubject("");
      setEmailBody("");
    } catch (error) {
      console.error("Error sending email:", error);
      toast.error("Failed to send email");
    } finally {
      setSendingEmail(false);
    }
  };

  const handleSendContract = async () => {
    if (!client?.email) {
      toast.error("Client has no email address");
      return;
    }

    setSendingContract(true);
    try {
      const { error } = await supabase.functions.invoke("send-reservation-email", {
        body: { reservationId },
      });

      if (error) throw error;
      toast.success("Contract email sent to client");
    } catch (error) {
      console.error("Error sending contract:", error);
      toast.error("Failed to send contract email");
    } finally {
      setSendingContract(false);
    }
  };

  const handleWhatsAppCustom = () => {
    if (!client?.phone) {
      toast.error("Client has no phone number");
      return;
    }
    if (!emailBody.trim()) {
      toast.error("Please enter a message");
      return;
    }
    openWhatsAppCustom(client.phone, clientName, emailSubject, emailBody);
    toast.success("WhatsApp opened in a new tab");
  };

  const handleWhatsAppContract = () => {
    if (!client?.phone) {
      toast.error("Client has no phone number");
      return;
    }
    openWhatsAppWithDocument(
      client.phone,
      clientName,
      "contract",
      reservation.reservation_number
    );
    toast.success("WhatsApp opened — please attach the document manually");
  };

  const showEmail = preference === "email" || preference === "both";
  const showWhatsApp = preference === "whatsapp" || preference === "both";

  if (!client?.email && !client?.phone) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <MessageCircle className="h-4 w-4" />
            Communication
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-6">
            <MessageCircle className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">
              This client doesn't have contact information on file.
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              Add an email or phone number to the client profile to send messages.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Contact Info */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <MessageCircle className="h-4 w-4" />
            Communication
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-muted/50 p-3 rounded-md space-y-1">
            <p className="text-sm text-muted-foreground">
              Client:{" "}
              <span className="font-medium text-foreground">
                {clientName}
              </span>
            </p>
            {client?.email && (
              <p className="text-sm text-muted-foreground">
                Email: <span className="font-medium text-foreground">{client.email}</span>
              </p>
            )}
            {client?.phone && (
              <p className="text-sm text-muted-foreground">
                Phone: <span className="font-medium text-foreground">{client.phone}</span>
              </p>
            )}
            <p className="text-sm text-muted-foreground">
              Preferred:{" "}
              <span className="font-medium text-foreground capitalize">{preference}</span>
            </p>
          </div>

          {/* Custom message form */}
          <div className="space-y-2">
            <Label htmlFor="comm-subject">Subject</Label>
            <Input
              id="comm-subject"
              placeholder="Enter subject..."
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="comm-body">Message</Label>
            <Textarea
              id="comm-body"
              placeholder="Write your message here..."
              rows={6}
              value={emailBody}
              onChange={(e) => setEmailBody(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {showEmail && (
              <Button
                onClick={handleSendEmail}
                disabled={sendingEmail || !emailSubject.trim() || !emailBody.trim() || !client?.email}
              >
                {sendingEmail ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Mail className="mr-2 h-4 w-4" />
                )}
                Send Email
              </Button>
            )}
            {showWhatsApp && (
              <Button
                variant="outline"
                className="border-green-500 text-green-700 hover:bg-green-50"
                onClick={handleWhatsAppCustom}
                disabled={!emailBody.trim() || !client?.phone}
              >
                <MessageCircle className="mr-2 h-4 w-4" />
                Send via WhatsApp
              </Button>
            )}
          </div>

          <Separator />

          {/* Quick document actions */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">Quick Send Documents</Label>
            <div className="flex flex-wrap gap-2">
              {showEmail && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSendContract}
                  disabled={sendingContract || !client?.email}
                >
                  {sendingContract ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <FileText className="mr-2 h-4 w-4" />
                  )}
                  Email Contract PDF
                </Button>
              )}
              {showWhatsApp && (
                <Button
                  variant="outline"
                  size="sm"
                  className="border-green-500 text-green-700 hover:bg-green-50"
                  onClick={handleWhatsAppContract}
                  disabled={!client?.phone}
                >
                  <MessageCircle className="mr-2 h-4 w-4" />
                  WhatsApp Contract
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
