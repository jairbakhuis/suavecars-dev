import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { Client } from "@/hooks/use-clients";
import { FileText, Loader2, Mail, Send } from "lucide-react";
import { toast } from "sonner";

interface EmailTabProps {
  reservationId: string;
  client: Client | undefined;
}

export function EmailTab({ reservationId, client }: EmailTabProps) {
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [sendingContract, setSendingContract] = useState(false);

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

  if (!client?.email) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Mail className="h-4 w-4" />
            Send Email to Client
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-6">
            <Mail className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">
              This client doesn't have an email address on file.
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              Add an email address to the client profile to send emails.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Mail className="h-4 w-4" />
          Send Email to Client
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="bg-muted/50 p-3 rounded-md">
          <p className="text-sm text-muted-foreground">
            Sending to:{" "}
            <span className="font-medium text-foreground">
              {client.first_name} {client.last_name}
            </span>{" "}
            ({client.email})
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="email-subject">Subject</Label>
          <Input
            id="email-subject"
            placeholder="Enter email subject..."
            value={emailSubject}
            onChange={(e) => setEmailSubject(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="email-body">Message</Label>
          <Textarea
            id="email-body"
            placeholder="Write your message here..."
            rows={6}
            value={emailBody}
            onChange={(e) => setEmailBody(e.target.value)}
          />
        </div>

        <div className="flex gap-2">
          <Button
            onClick={handleSendEmail}
            disabled={sendingEmail || !emailSubject.trim() || !emailBody.trim()}
          >
            {sendingEmail ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Send className="mr-2 h-4 w-4" />
            )}
            Send Email
          </Button>
          <Button
            variant="outline"
            onClick={handleSendContract}
            disabled={sendingContract}
          >
            {sendingContract ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <FileText className="mr-2 h-4 w-4" />
            )}
            Send Contract PDF
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
