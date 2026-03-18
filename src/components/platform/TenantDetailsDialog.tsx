import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useQuery } from "@tanstack/react-query";
import { Separator } from "@/components/ui/separator";
import { useUpdateTenant } from "@/hooks/use-tenants";
import { Building2, Globe, Mail, CreditCard, Calendar, Hash, Loader2, LogIn, FileText, Download, Shield, Send, Eye, MailPlus, BarChart2, Plug, AlertTriangle, BookOpen } from "lucide-react";
import { format, addDays } from "date-fns";
import { StatusBadge } from "@/components/ui/status-badge";
import { useNavigate } from "react-router-dom";
import { useTenantAgreement, getAgreementSignedUrl } from "@/hooks/use-tenant-agreement";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";


interface Tenant {
  id: string;
  name: string;
  slug: string;
  custom_domain?: string | null;
  billing_currency: string;
  billing_email?: string | null;
  subscription_status: string;
  trial_ends_at?: string | null;
  created_at: string;
  vehicle_count?: number;
  analytics_enabled?: boolean;
}

interface TenantDetailsDialogProps {
  tenant: Tenant | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TenantDetailsDialog({ tenant, open, onOpenChange }: TenantDetailsDialogProps) {
  const updateTenant = useUpdateTenant();
  const navigate = useNavigate();
  const { data: agreement } = useTenantAgreement(tenant?.id);


  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [customDomain, setCustomDomain] = useState("");
  const [billingEmail, setBillingEmail] = useState("");
  const [billingCurrency, setBillingCurrency] = useState("USD");
  const [subscriptionStatus, setSubscriptionStatus] = useState("trial");
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);
  const [integrationsEnabled, setIntegrationsEnabled] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [isResendingInvite, setIsResendingInvite] = useState(false);
  const [pdfViewerOpen, setPdfViewerOpen] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isLoadingPdf, setIsLoadingPdf] = useState(false);
  const [zohoExportCurrency, setZohoExportCurrency] = useState<string>("");
  const [trialDaysPromptOpen, setTrialDaysPromptOpen] = useState(false);
  const [trialDays, setTrialDays] = useState("14");

  // Fetch tenant's business settings to determine available currencies
  const { data: tenantSettings } = useQuery({
    queryKey: ["tenant-business-settings", tenant?.id],
    queryFn: async () => {
      if (!tenant) return [];
      const { data, error } = await supabase
        .from("business_settings")
        .select("key, value")
        .eq("tenant_id", tenant.id)
        .in("key", ["currency", "dual_currency_enabled", "dual_currency_code"]);
      if (error) throw error;
      return data || [];
    },
    enabled: !!tenant?.id,
  });

  // Compute available Zoho export currencies from tenant's configured currencies
  const tenantBaseCurrency = tenantSettings?.find((s) => s.key === "currency")?.value || "EUR";
  const dualEnabled = tenantSettings?.find((s) => s.key === "dual_currency_enabled")?.value === "true";
  const dualCode = tenantSettings?.find((s) => s.key === "dual_currency_code")?.value || "";
  const availableZohoCurrencies = (() => {
    const currencies = [tenantBaseCurrency];
    if (dualEnabled && dualCode && dualCode !== tenantBaseCurrency) {
      currencies.push(dualCode);
    }
    return currencies.filter((c) => ["USD", "EUR", "XCG"].includes(c));
  })();

  // Warning: zoho_export_currency is set but no longer in tenant's configured currencies
  const zohoExportCurrencyMismatch = zohoExportCurrency && !availableZohoCurrencies.includes(zohoExportCurrency);

  // Fetch the owner email for this tenant
  const { data: ownerEmail } = useQuery({
    queryKey: ["tenant-owner-email", tenant?.id],
    queryFn: async () => {
      if (!tenant) return null;
      const { data } = await supabase
        .from("authorized_admin_emails")
        .select("email")
        .eq("tenant_id", tenant.id)
        .eq("role", "admin")
        .limit(1)
        .single();
      return data?.email || null;
    },
    enabled: !!tenant?.id,
  });

  const handleResendInvitation = async () => {
    if (!tenant || !ownerEmail) return;
    setIsResendingInvite(true);
    try {
      const { error } = await supabase.functions.invoke("send-admin-invite", {
        body: {
          email: ownerEmail,
          role: "admin",
          businessName: tenant.name,
          tenantSlug: tenant.slug,
        },
      });
      if (error) throw error;
      toast.success(`Invitation resent to ${ownerEmail}`);
    } catch (err) {
      toast.error("Failed to resend invitation: " + (err instanceof Error ? err.message : "Unknown error"));
    } finally {
      setIsResendingInvite(false);
    }
  };

  const handleViewAgreement = async () => {
    if (!agreement?.signature_url) return;
    setIsLoadingPdf(true);
    try {
      const url = await getAgreementSignedUrl(agreement.signature_url);
      setPdfUrl(url);
      setPdfViewerOpen(true);
    } catch {
      toast.error("Could not load the agreement PDF.");
    } finally {
      setIsLoadingPdf(false);
    }
  };

  const handleResendAgreementEmail = async () => {
    if (!agreement || !tenant) return;
    setIsSendingEmail(true);
    try {
      const storagePath = agreement.signature_url?.replace(/^.*tenant-agreements\//, "") ?? "";
      const { data, error } = await supabase.functions.invoke("send-agreement-email", {
        body: {
          tenantId: tenant.id,
          businessName: agreement.business_name,
          signedByName: agreement.signed_by_name,
          signedAt: agreement.signed_at,
          ipAddress: agreement.ip_address,
          storagePath,
        },
      });
      if (error) throw error;
      toast.success(`Agreement email sent to ${data?.sentTo}`);
    } catch (err) {
      toast.error("Failed to send email: " + (err instanceof Error ? err.message : "Unknown error"));
    } finally {
      setIsSendingEmail(false);
    }
  };

  useEffect(() => {
    if (tenant) {
      setName(tenant.name);
      setSlug(tenant.slug);
      setCustomDomain(tenant.custom_domain || "");
      setBillingEmail(tenant.billing_email || "");
      setBillingCurrency(tenant.billing_currency || "USD");
      setSubscriptionStatus(tenant.subscription_status);
      setAnalyticsEnabled(tenant.analytics_enabled ?? false);
      setIntegrationsEnabled((tenant as any).integrations_enabled ?? false);
      setZohoExportCurrency((tenant as any).zoho_export_currency || "");
    }
  }, [tenant]);

  if (!tenant) return null;

  const isDirty =
    name !== tenant.name ||
    slug !== tenant.slug ||
    customDomain !== (tenant.custom_domain || "") ||
    billingEmail !== (tenant.billing_email || "") ||
    billingCurrency !== tenant.billing_currency ||
    subscriptionStatus !== tenant.subscription_status ||
    analyticsEnabled !== (tenant.analytics_enabled ?? false) ||
    integrationsEnabled !== ((tenant as any).integrations_enabled ?? false) ||
    zohoExportCurrency !== ((tenant as any).zoho_export_currency || "");

  const handleSave = () => {
    const payload: any = {
      id: tenant.id,
      name: name.trim(),
      slug: slug.trim(),
      custom_domain: customDomain.trim() || null,
      billing_email: billingEmail.trim() || null,
      billing_currency: billingCurrency as "USD" | "XCG",
      subscription_status: subscriptionStatus as any,
      analytics_enabled: analyticsEnabled,
      integrations_enabled: integrationsEnabled,
      zoho_export_currency: zohoExportCurrency || null,
    };

    // When switching to trial, set trial_ends_at
    if (subscriptionStatus === "trial" && tenant.subscription_status !== "trial") {
      const days = parseInt(trialDays) || 14;
      payload.trial_ends_at = addDays(new Date(), days).toISOString();
    }

    updateTenant.mutate(payload, { onSuccess: () => onOpenChange(false) });
  };

  const getStatusVariant = (status: string) => {
    switch (status) {
      case "active": return "available" as const;
      case "trial": return "reserved" as const;
      case "demo": return "reserved" as const;
      case "suspended": return "maintenance" as const;
      case "cancelled": return "rented" as const;
      default: return "reserved" as const;
    }
  };

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
              <Building2 className="h-4 w-4 text-primary" />
            </div>
            Tenant Details
          </DialogTitle>
        </DialogHeader>

        {/* Read-only info row */}
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Hash className="h-3 w-3" />
            /{tenant.slug}
          </span>
          <span className="flex items-center gap-1">
            <Calendar className="h-3 w-3" />
            Created {format(new Date(tenant.created_at), "MMM d, yyyy")}
          </span>
          {tenant.vehicle_count !== undefined && (
            <span className="flex items-center gap-1">
              🚗 {tenant.vehicle_count} vehicle{tenant.vehicle_count !== 1 ? "s" : ""}
            </span>
          )}
          <StatusBadge variant={getStatusVariant(tenant.subscription_status)}>
            {tenant.subscription_status}
          </StatusBadge>
        </div>

        <Separator />

        <div className="space-y-4">
          {/* Business name */}
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5" /> Business Name
            </Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme Car Rentals" />
          </div>

          {/* Slug */}
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5">
              <Hash className="h-3.5 w-3.5" /> Slug
            </Label>
            <div className="flex items-center">
              <span className="rounded-l-md border border-r-0 bg-muted px-3 py-2 text-sm text-muted-foreground">
                /
              </span>
              <Input
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
                placeholder="acme-rentals"
                className="rounded-l-none"
              />
            </div>
          </div>

          {/* Billing email */}
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5" /> Billing Email
              <span className="text-xs text-muted-foreground font-normal">(for invoice delivery)</span>
            </Label>
            <Input
              type="email"
              value={billingEmail}
              onChange={(e) => setBillingEmail(e.target.value)}
              placeholder="billing@example.com"
            />
          </div>

          {/* Custom domain */}
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5" /> Custom Domain
            </Label>
            <Input
              value={customDomain}
              onChange={(e) => setCustomDomain(e.target.value)}
              placeholder="rentals.example.com"
            />
            {customDomain && (
              <p className="text-xs text-muted-foreground">A record → 185.158.133.1</p>
            )}
          </div>

          {/* Billing currency + subscription status side by side */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5">
                <CreditCard className="h-3.5 w-3.5" /> Billing Currency
              </Label>
              <Select value={billingCurrency} onValueChange={setBillingCurrency}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="USD">USD ($5.60 / vehicle)</SelectItem>
                  <SelectItem value="XCG">XCG (10 / vehicle)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Subscription Status</Label>
              <Select value={subscriptionStatus} onValueChange={(val) => {
                if (val === "trial" && subscriptionStatus !== "trial") {
                  setTrialDaysPromptOpen(true);
                } else {
                  setTrialDaysPromptOpen(false);
                  setSubscriptionStatus(val);
                }
              }}>
                <SelectTrigger>
                  <SelectValue>
                    {subscriptionStatus === "suspended" ? "Blocked" : subscriptionStatus === "demo" ? "Demo" : subscriptionStatus.charAt(0).toUpperCase() + subscriptionStatus.slice(1)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="trial">Trial</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="demo">Demo</SelectItem>
                  <SelectItem value="suspended">Blocked</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Trial Days Prompt (inline) */}
          {trialDaysPromptOpen && (
            <div className="rounded-lg border-2 border-primary/30 bg-primary/5 p-4 space-y-3">
              <div className="space-y-1">
                <p className="text-sm font-medium">Set Trial Duration</p>
                <p className="text-xs text-muted-foreground">
                  How many days should this trial last? After these days expire, the tenant will be automatically blocked.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="trial-days">Number of days</Label>
                <Input
                  id="trial-days"
                  type="number"
                  min="1"
                  max="365"
                  value={trialDays}
                  onChange={(e) => setTrialDays(e.target.value)}
                />
              </div>
              <div className="flex gap-2 justify-end">
                <Button variant="ghost" size="sm" onClick={() => setTrialDaysPromptOpen(false)}>
                  Cancel
                </Button>
                <Button size="sm" onClick={() => {
                  const days = parseInt(trialDays);
                  if (!days || days < 1) {
                    toast.error("Please enter a valid number of days");
                    return;
                  }
                  setSubscriptionStatus("trial");
                  setTrialDaysPromptOpen(false);
                }}>
                  Set Trial
                </Button>
              </div>
            </div>
          )
          </div>
          {/* Add-ons */}
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div className="flex items-center gap-2">
              <BarChart2 className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">Analytics</p>
                <p className="text-xs text-muted-foreground">Enable advanced analytics dashboard</p>
              </div>
            </div>
            <Switch checked={analyticsEnabled} onCheckedChange={setAnalyticsEnabled} />
          </div>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div className="flex items-center gap-2">
              <Plug className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">Integrations</p>
                <p className="text-xs text-muted-foreground">Enable third-party integrations (Zoho Books, etc.)</p>
              </div>
            </div>
            <Switch
              checked={integrationsEnabled}
              onCheckedChange={(checked) => {
                // Block enabling integrations without zoho export currency
                if (checked && !zohoExportCurrency) {
                  toast.error("Please set a Zoho Export Currency before enabling integrations.");
                  return;
                }
                setIntegrationsEnabled(checked);
              }}
            />
          </div>

          {/* Zoho Export Currency */}
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5" /> Zoho Export Currency
              <span className="text-xs text-muted-foreground font-normal">(required for Zoho sync)</span>
            </Label>
            <Select value={zohoExportCurrency} onValueChange={setZohoExportCurrency}>
              <SelectTrigger>
                <SelectValue placeholder="Select currency…" />
              </SelectTrigger>
              <SelectContent>
                {availableZohoCurrencies.map((code) => (
                  <SelectItem key={code} value={code}>
                    {code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {availableZohoCurrencies.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No currencies configured for this tenant yet.
              </p>
            )}
            {zohoExportCurrencyMismatch && (
              <div className="flex items-start gap-1.5 rounded-md bg-amber-50 border border-amber-200 p-2 dark:bg-amber-950/20 dark:border-amber-800">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 mt-0.5 shrink-0" />
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  This tenant's Zoho export currency ({zohoExportCurrency}) is no longer configured in their SuaveCars settings. Please review.
                </p>
              </div>
            )}
          </div>
        </div>

        <Separator />

        {/* Service Agreement Section */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">Service Agreement</span>
          </div>
          {agreement ? (
            <div className="rounded-lg border bg-status-available/10 p-3 space-y-2">
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                <span className="text-muted-foreground">Signed by</span>
                <span className="font-medium">{agreement.signed_by_name}</span>
                <span className="text-muted-foreground">Business name</span>
                <span className="font-medium">{agreement.business_name}</span>
                <span className="text-muted-foreground">Signed at</span>
                <span className="font-medium">{format(new Date(agreement.signed_at), "MMM d, yyyy HH:mm")}</span>
                {agreement.ip_address && (
                  <>
                    <span className="text-muted-foreground">IP address</span>
                    <span className="font-medium font-mono">{agreement.ip_address}</span>
                  </>
                )}
                <span className="text-muted-foreground">Terms version</span>
                <span className="font-medium">{agreement.terms_version}</span>
              </div>
              <div className="flex gap-2">
                {agreement.signature_url && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={handleViewAgreement}
                    disabled={isLoadingPdf}
                  >
                    {isLoadingPdf ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Eye className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    View Agreement
                  </Button>
                )}
                {agreement.signature_url && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={async () => {
                      try {
                        const url = await getAgreementSignedUrl(agreement.signature_url!);
                        window.open(url, "_blank");
                      } catch {
                        // silently fail
                      }
                    }}
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    Download
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={handleResendAgreementEmail}
                  disabled={isSendingEmail}
                >
                  {isSendingEmail ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  {isSendingEmail ? "Sending…" : "Resend"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border bg-warning/10 p-3">
              <p className="text-xs text-warning-foreground flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5" />
                No service agreement signed yet. The tenant will be prompted upon next login.
              </p>
            </div>
          )}
        </div>

        {/* Resend Invitation */}
        {ownerEmail && (
          <>
            <Separator />
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <MailPlus className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium">Owner Invitation</span>
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">
                  Invite email: <span className="font-medium text-foreground">{ownerEmail}</span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleResendInvitation}
                  disabled={isResendingInvite}
                >
                  {isResendingInvite ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  {isResendingInvite ? "Sending…" : "Resend Invitation"}
                </Button>
              </div>
            </div>
          </>
        )}

        <Separator />

        <div className="flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onOpenChange(false);
              navigate(`/${tenant.slug}/admin`);
            }}
          >
            <LogIn className="mr-1.5 h-3.5 w-3.5" />
            Enter as Admin
          </Button>

          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={!isDirty || updateTenant.isPending}>
              {updateTenant.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Changes
            </Button>
          </div>
        </div>
      </DialogContent>

      {/* PDF Viewer Sheet */}
      <Sheet open={pdfViewerOpen} onOpenChange={setPdfViewerOpen}>
        <SheetContent side="right" className="w-full sm:max-w-3xl p-0 flex flex-col">
          <SheetHeader className="px-6 py-4 border-b flex-shrink-0">
            <SheetTitle className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Service Agreement — {agreement?.business_name}
            </SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-hidden">
            {pdfUrl && (
              <iframe
                src={pdfUrl}
                className="w-full h-full border-0"
                title="Service Agreement PDF"
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </Dialog>

    {/* Trial Days Prompt */}
    <AlertDialog open={trialDaysPromptOpen} onOpenChange={setTrialDaysPromptOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Set Trial Duration</AlertDialogTitle>
          <AlertDialogDescription>
            How many days should this trial last? After these days expire, the tenant will be automatically blocked.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="py-4">
          <Label htmlFor="trial-days">Number of days</Label>
          <Input
            id="trial-days"
            type="number"
            min="1"
            max="365"
            value={trialDays}
            onChange={(e) => setTrialDays(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => {
            const days = parseInt(trialDays);
            if (!days || days < 1) {
              toast.error("Please enter a valid number of days");
              return;
            }
            setSubscriptionStatus("trial");
            setTrialDaysPromptOpen(false);
          }}>
            Set Trial
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}

