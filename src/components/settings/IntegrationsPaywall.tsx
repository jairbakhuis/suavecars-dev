import { useState, useEffect } from "react";
import { Plug, BookOpen } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { toast } from "sonner";

export function IntegrationsPaywall() {
  const [dialogOpen, setDialogOpen] = useState(true);
  const [sending, setSending] = useState(false);
  const { tenantName, tenantSlug } = useTenant();

  useEffect(() => {
    setDialogOpen(true);
  }, []);

  const handleInterested = async () => {
    setSending(true);
    try {
      await supabase.functions.invoke("send-support-email", {
        body: {
          subject: `Integrations Interest — ${tenantName || tenantSlug || "Unknown tenant"}`,
          message: `Tenant "${tenantName}" (slug: ${tenantSlug}) has expressed interest in enabling the Integrations add-on.`,
          userEmail: "noreply@suavecars.com",
        },
      });
      toast.success("Thanks for your interest! We'll be in touch soon.");
      setDialogOpen(false);
    } catch {
      toast.error("Something went wrong. Please try again later.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="relative">
      {/* Info dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plug className="h-5 w-5 text-primary" />
              Integrations Preview
            </DialogTitle>
            <DialogDescription>
              The content shown on this page is a <strong>preview</strong> of what the Integrations add-on offers. Enable it to connect your accounting software and automate invoice syncing.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3 pt-2">
            <Button onClick={handleInterested} disabled={sending}>
              {sending ? "Sending…" : "I'm interested"}
            </Button>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Just browsing
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Blurred dummy content */}
      <div className="filter blur-[3px] pointer-events-none select-none opacity-70 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5" />
              Zoho Books
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3 p-4 rounded-lg bg-muted/50 border">
              <div className="flex-1">
                <p className="font-medium">Not Connected</p>
                <p className="text-sm text-muted-foreground">
                  Connect your Zoho Books account to automatically sync invoices and contacts.
                </p>
              </div>
              <Badge variant="outline">Inactive</Badge>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Zoho Data Center Region</label>
              <div className="h-9 rounded-md border bg-background px-3 py-2 text-sm text-muted-foreground w-64">
                United States (.com)
              </div>
            </div>
            <div className="h-10 rounded-md bg-primary/20 w-full" />
          </CardContent>
        </Card>
      </div>

      {/* Overlay CTA */}
      <div className="absolute inset-0 flex items-center justify-center z-10">
        <div className="bg-card/95 backdrop-blur-sm border rounded-2xl p-8 shadow-xl max-w-md text-center space-y-4">
          <div className="mx-auto rounded-full bg-primary/10 p-4 w-fit">
            <Plug className="h-8 w-8 text-primary" />
          </div>
          <h3 className="text-xl font-bold">Unlock Integrations</h3>
          <p className="text-sm text-muted-foreground">
            Connect with Zoho Books and other accounting tools to automate invoice syncing, contact management, and more.
          </p>
          <p className="text-sm text-muted-foreground">
            This page shows a preview. Contact your platform administrator to enable integrations for your account.
          </p>
          <Button onClick={() => setDialogOpen(true)} variant="default" size="sm">
            I'm interested
          </Button>
        </div>
      </div>
    </div>
  );
}
