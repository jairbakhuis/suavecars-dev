import { useState, useEffect } from "react";
import { PlatformLayout } from "@/components/platform/PlatformLayout";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { usePlatformSettings, useUpdatePlatformSetting, getPlatformSetting } from "@/hooks/use-platform-settings";
import { Building2, CreditCard, Landmark, Bell, DollarSign, Loader2, Save } from "lucide-react";
import { toast } from "sonner";

export default function PlatformSettings() {
  const { data: settings, isLoading } = usePlatformSettings();
  const updateSetting = useUpdatePlatformSetting();

  const [values, setValues] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (settings) {
      const map: Record<string, string> = {};
      settings.forEach((s) => { map[s.key] = s.value; });
      setValues(map);
      setDirty(new Set());
    }
  }, [settings]);

  const handleChange = (key: string, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setDirty((prev) => new Set(prev).add(key));
  };

  const handleSaveAll = async () => {
    const keysToSave = Array.from(dirty);
    if (keysToSave.length === 0) return;

    try {
      await Promise.all(
        keysToSave.map((key) => updateSetting.mutateAsync({ key, value: values[key] || "" }))
      );
      setDirty(new Set());
      toast.success("Settings saved");
    } catch {
      // Error handled by mutation
    }
  };

  if (isLoading) {
    return (
      <PlatformLayout>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </PlatformLayout>
    );
  }

  return (
    <PlatformLayout>
      <div className="flex items-center justify-between mb-6">
        <PageHeader
          title="Platform Settings"
          description="Manage payment details, pricing, and notifications"
        />
        <Button onClick={handleSaveAll} disabled={dirty.size === 0 || updateSetting.isPending}>
          {updateSetting.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Changes
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Company Info */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4" /> Company Information
            </CardTitle>
            <CardDescription>Used on invoices and communications</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Company Name</Label>
              <Input
                value={values.company_name || ""}
                onChange={(e) => handleChange("company_name", e.target.value)}
                placeholder="SuaveCars"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Notification Email</Label>
              <Input
                type="email"
                value={values.notification_email || ""}
                onChange={(e) => handleChange("notification_email", e.target.value)}
                placeholder="admin@example.com"
              />
              <p className="text-xs text-muted-foreground">Receives signup notifications</p>
            </div>
          </CardContent>
        </Card>

        {/* Bank Details */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Landmark className="h-4 w-4" /> Bank Payment Details
            </CardTitle>
            <CardDescription>Shown on platform invoices for bank transfers</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Bank Name</Label>
              <Input
                value={values.bank_name || ""}
                onChange={(e) => handleChange("bank_name", e.target.value)}
                placeholder="e.g. Orco Bank Curaçao"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Account Number</Label>
              <Input
                value={values.bank_account || ""}
                onChange={(e) => handleChange("bank_account", e.target.value)}
                placeholder="e.g. 1172150295"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Account Holder</Label>
              <Input
                value={values.bank_account_holder || ""}
                onChange={(e) => handleChange("bank_account_holder", e.target.value)}
                placeholder="e.g. Jair Bakhuis"
              />
            </div>
            <div className="space-y-1.5">
              <Label>BIC / SWIFT <span className="text-muted-foreground font-normal">(optional)</span></Label>
              <Input
                value={values.bank_bic_swift || ""}
                onChange={(e) => handleChange("bank_bic_swift", e.target.value)}
                placeholder="e.g. ORCOAWCU"
              />
            </div>
          </CardContent>
        </Card>

        {/* Stripe / Online Payments */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CreditCard className="h-4 w-4" /> Online Payments
            </CardTitle>
            <CardDescription>Stripe payment link for online invoice payments</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Stripe Payment Link</Label>
              <Input
                value={values.stripe_payment_link || ""}
                onChange={(e) => handleChange("stripe_payment_link", e.target.value)}
                placeholder="https://buy.stripe.com/..."
              />
              <p className="text-xs text-muted-foreground">If set, a "Pay Online" button appears on invoice emails</p>
            </div>
          </CardContent>
        </Card>

        {/* Pricing */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <DollarSign className="h-4 w-4" /> Vehicle Pricing
            </CardTitle>
            <CardDescription>Monthly rate per vehicle used for invoicing</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>USD per vehicle</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={values.unit_price_usd || ""}
                  onChange={(e) => handleChange("unit_price_usd", e.target.value)}
                  placeholder="5.60"
                />
              </div>
              <div className="space-y-1.5">
                <Label>XCG per vehicle</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={values.unit_price_xcg || ""}
                  onChange={(e) => handleChange("unit_price_xcg", e.target.value)}
                  placeholder="10"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Invoice Footer */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="h-4 w-4" /> Invoice Footer Note
            </CardTitle>
            <CardDescription>Custom text at the bottom of all platform invoices</CardDescription>
          </CardHeader>
          <CardContent>
            <Textarea
              value={values.invoice_footer_note || ""}
              onChange={(e) => handleChange("invoice_footer_note", e.target.value)}
              placeholder="e.g. Thank you for your business! Payment is due within 14 days."
              rows={3}
            />
          </CardContent>
        </Card>
      </div>
    </PlatformLayout>
  );
}
