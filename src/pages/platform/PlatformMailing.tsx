import { useState } from "react";
import { PlatformLayout } from "@/components/platform/PlatformLayout";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useTenants } from "@/hooks/use-tenants";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Send, Loader2, Users, CheckSquare } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export default function PlatformMailing() {
  const { data: tenants, isLoading: tenantsLoading } = useTenants();
  const [selectedTenantIds, setSelectedTenantIds] = useState<string[]>([]);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  const activeTenants = tenants?.filter(
    (t: any) => t.subscription_status !== "cancelled"
  ) || [];

  const allSelected = activeTenants.length > 0 && selectedTenantIds.length === activeTenants.length;

  const toggleAll = () => {
    if (allSelected) {
      setSelectedTenantIds([]);
    } else {
      setSelectedTenantIds(activeTenants.map((t: any) => t.id));
    }
  };

  const toggleTenant = (id: string) => {
    setSelectedTenantIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSend = async () => {
    if (!subject.trim() || !body.trim()) {
      toast.error("Please fill in subject and message");
      return;
    }
    if (selectedTenantIds.length === 0) {
      toast.error("Please select at least one tenant");
      return;
    }

    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-platform-mail", {
        body: {
          tenant_ids: selectedTenantIds,
          subject: subject.trim(),
          message: body.trim(),
        },
      });

      if (error) throw error;

      const sent = data?.sent || 0;
      const failed = data?.failed || 0;
      
      if (failed > 0) {
        toast.warning(`Sent to ${sent} tenant(s), ${failed} failed`);
      } else {
        toast.success(`Email sent to ${sent} tenant(s)`);
      }

      setSubject("");
      setBody("");
      setSelectedTenantIds([]);
    } catch (err: any) {
      toast.error(`Failed to send: ${err.message}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <PlatformLayout>
      <PageHeader
        title="Mailing"
        description="Send announcements to your tenants"
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        {/* Tenant selector */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Users className="h-4 w-4" />
                Recipients
              </CardTitle>
              <Button variant="ghost" size="sm" onClick={toggleAll}>
                <CheckSquare className="h-4 w-4 mr-1" />
                {allSelected ? "Deselect all" : "Select all"}
              </Button>
            </div>
            {selectedTenantIds.length > 0 && (
              <Badge variant="secondary" className="w-fit">
                {selectedTenantIds.length} selected
              </Badge>
            )}
          </CardHeader>
          <CardContent className="max-h-[500px] overflow-y-auto space-y-1">
            {tenantsLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : activeTenants.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4">No tenants found</p>
            ) : (
              activeTenants.map((tenant: any) => (
                <label
                  key={tenant.id}
                  className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-muted cursor-pointer transition-colors"
                >
                  <Checkbox
                    checked={selectedTenantIds.includes(tenant.id)}
                    onCheckedChange={() => toggleTenant(tenant.id)}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{tenant.name}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {tenant.billing_email || tenant.slug}
                    </p>
                  </div>
                  <Badge
                    variant={tenant.subscription_status === "active" ? "default" : "secondary"}
                    className="text-[10px] shrink-0"
                  >
                    {tenant.subscription_status}
                  </Badge>
                </label>
              ))
            )}
          </CardContent>
        </Card>

        {/* Email compose */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Send className="h-4 w-4" />
              Compose Email
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="subject">Subject</Label>
              <Input
                id="subject"
                placeholder="e.g. Platform maintenance scheduled"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="message">Message</Label>
              <Textarea
                id="message"
                placeholder="Write your message here..."
                rows={12}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </div>

            <Button
              onClick={handleSend}
              disabled={sending || !subject.trim() || !body.trim() || selectedTenantIds.length === 0}
              className="w-full"
            >
              {sending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4 mr-2" />
                  Send to {selectedTenantIds.length} tenant{selectedTenantIds.length !== 1 ? "s" : ""}
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      </div>
    </PlatformLayout>
  );
}
