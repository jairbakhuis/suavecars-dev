import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { useBusinessSettings, useUpdateBusinessSetting } from "@/hooks/use-settings";
import { useTenant } from "@/contexts/TenantContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  CreditCard,
  DollarSign,
  Building2,
  Zap,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Loader2,
  Unplug,
  Percent,
} from "lucide-react";

interface StripeStatus {
  connected: boolean;
  accountId?: string;
  onboarding_complete?: boolean;
  charges_enabled?: boolean;
  payouts_enabled?: boolean;
  business_profile?: { name?: string };
}

export interface PaymentSurchargeConfig {
  percentage: number;
  label: string;
}

export type PaymentSurcharges = Record<string, PaymentSurchargeConfig>;

const PAYMENT_METHODS = [
  { key: "cash", label: "Cash", icon: DollarSign, description: "Accept cash payments at pickup/return" },
  { key: "card", label: "Card (POS)", icon: CreditCard, description: "Accept card payments via POS terminal" },
  { key: "bank_transfer", label: "Bank Transfer", icon: Building2, description: "Accept bank transfer payments" },
  { key: "stripe", label: "Stripe (Online)", icon: Zap, description: "Accept online payments via Stripe" },
];

export function parsePaymentSurcharges(settings: { key: string; value: string }[]): PaymentSurcharges {
  const raw = settings.find((s) => s.key === "payment_surcharges")?.value;
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}

export function PaymentSettingsTab() {
  const { t } = useTranslation();
  const { tenantId } = useTenant();
  const { data: settings = [] } = useBusinessSettings();
  const updateSetting = useUpdateBusinessSetting();
  const [stripeStatus, setStripeStatus] = useState<StripeStatus | null>(null);
  const [loadingStripe, setLoadingStripe] = useState(false);
  const [connectingStripe, setConnectingStripe] = useState(false);
  const [disconnectingStripe, setDisconnectingStripe] = useState(false);

  // Parse enabled payment methods
  const enabledMethodsStr = settings.find((s) => s.key === "payment_methods_enabled")?.value;
  const enabledMethods: string[] = enabledMethodsStr
    ? (() => { try { return JSON.parse(enabledMethodsStr); } catch { return ["cash", "card", "bank_transfer"]; } })()
    : ["cash", "card", "bank_transfer"];

  // Parse surcharges
  const surcharges = parsePaymentSurcharges(settings);

  // Fetch Stripe status on mount
  useEffect(() => {
    if (tenantId) fetchStripeStatus();
  }, [tenantId]);

  // Check for Stripe return URL params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const stripeParam = params.get("stripe");
    const accountParam = params.get("account");

    if (stripeParam === "complete" && accountParam && tenantId) {
      verifyStripeAccount(accountParam);
      // Clean URL
      const url = new URL(window.location.href);
      url.searchParams.delete("stripe");
      url.searchParams.delete("account");
      window.history.replaceState({}, "", url.toString());
    }
  }, [tenantId]);

  const fetchStripeStatus = async () => {
    setLoadingStripe(true);
    try {
      const { data, error } = await supabase.functions.invoke("stripe-connect-onboard", {
        body: { tenantId, action: "status" },
      });
      if (error) throw error;
      setStripeStatus(data);
    } catch (err) {
      console.error("Failed to fetch Stripe status:", err);
      setStripeStatus({ connected: false });
    } finally {
      setLoadingStripe(false);
    }
  };

  const verifyStripeAccount = async (accountId: string) => {
    try {
      const { data, error } = await supabase.functions.invoke("stripe-connect-onboard", {
        body: { tenantId, action: "verify", accountId },
      });
      if (error) throw error;
      if (data.onboarding_complete) {
        toast.success("Stripe account connected successfully!");
        // Auto-enable stripe payment method
        if (!enabledMethods.includes("stripe")) {
          const newMethods = [...enabledMethods, "stripe"];
          await updateSetting.mutateAsync({
            key: "payment_methods_enabled",
            value: JSON.stringify(newMethods),
          });
        }
      } else {
        toast.info("Stripe onboarding incomplete. Please complete the setup.");
      }
      fetchStripeStatus();
    } catch (err) {
      console.error("Failed to verify Stripe:", err);
      toast.error("Failed to verify Stripe account");
    }
  };

  const handleConnectStripe = async () => {
    setConnectingStripe(true);
    try {
      const { data, error } = await supabase.functions.invoke("stripe-connect-onboard", {
        body: { tenantId, action: "create" },
      });
      if (error) throw error;
      if (data.url) {
        const stripeWindow = window.open(data.url, "_blank", "noopener,noreferrer");
        if (!stripeWindow) {
          window.location.assign(data.url);
        }
      }
    } catch (err) {
      console.error("Failed to start Stripe onboarding:", err);
      toast.error("Failed to start Stripe setup");
    } finally {
      setConnectingStripe(false);
    }
  };

  const handleDisconnectStripe = async () => {
    setDisconnectingStripe(true);
    try {
      const { data, error } = await supabase.functions.invoke("stripe-connect-onboard", {
        body: { tenantId, action: "disconnect" },
      });
      if (error) throw error;
      // Remove stripe from enabled methods
      const newMethods = enabledMethods.filter((m) => m !== "stripe");
      await updateSetting.mutateAsync({
        key: "payment_methods_enabled",
        value: JSON.stringify(newMethods),
      });
      setStripeStatus({ connected: false });
      toast.success("Stripe account disconnected");
    } catch (err) {
      console.error("Failed to disconnect Stripe:", err);
      toast.error("Failed to disconnect Stripe");
    } finally {
      setDisconnectingStripe(false);
    }
  };

  const togglePaymentMethod = async (methodKey: string, enabled: boolean) => {
    // Don't allow enabling stripe if not connected
    if (methodKey === "stripe" && enabled && !stripeStatus?.onboarding_complete) {
      toast.error("Please connect your Stripe account first");
      return;
    }

    const newMethods = enabled
      ? [...enabledMethods, methodKey]
      : enabledMethods.filter((m) => m !== methodKey);

    await updateSetting.mutateAsync({
      key: "payment_methods_enabled",
      value: JSON.stringify(newMethods),
    });
    toast.success(`Payment method ${enabled ? "enabled" : "disabled"}`);
  };

  const updateSurcharge = async (methodKey: string, field: "percentage" | "label", value: string) => {
    const updated = { ...surcharges };
    if (!updated[methodKey]) {
      const methodDef = PAYMENT_METHODS.find(m => m.key === methodKey);
      updated[methodKey] = { percentage: 0, label: `${methodDef?.label || methodKey} surcharge` };
    }

    if (field === "percentage") {
      const num = parseFloat(value);
      if (value !== "" && (isNaN(num) || num < 0 || num > 100)) {
        toast.error("Surcharge must be between 0 and 100%");
        return;
      }
      updated[methodKey].percentage = value === "" ? 0 : num;
    } else {
      updated[methodKey].label = value;
    }

    // Remove entry if both empty
    if (updated[methodKey].percentage === 0 && !updated[methodKey].label) {
      delete updated[methodKey];
    }

    await updateSetting.mutateAsync({
      key: "payment_surcharges",
      value: JSON.stringify(updated),
    });
  };

  return (
    <div className="space-y-6">
      {/* Payment Methods */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5" />
            {t("settings.paymentMethods", "Payment Methods")}
          </CardTitle>
          <CardDescription>
            {t("settings.paymentMethodsDesc", "Configure which payment methods are available during pickup and return")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {PAYMENT_METHODS.map((method) => {
            const Icon = method.icon;
            const isEnabled = enabledMethods.includes(method.key);
            const isStripeDisabled = method.key === "stripe" && !stripeStatus?.onboarding_complete;
            const surcharge = surcharges[method.key];

            return (
              <div key={method.key} className="space-y-3">
                <div className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-md bg-muted">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <Label className="font-medium">{method.label}</Label>
                      <p className="text-sm text-muted-foreground">{method.description}</p>
                      {isStripeDisabled && (
                        <p className="text-xs text-amber-600 mt-1">Connect Stripe account below to enable</p>
                      )}
                    </div>
                  </div>
                  <Switch
                    checked={isEnabled}
                    onCheckedChange={(checked) => togglePaymentMethod(method.key, checked)}
                    disabled={isStripeDisabled}
                  />
                </div>

                {/* Surcharge settings - shown when method is enabled */}
                {isEnabled && (
                  <div className="ml-12 pl-3 border-l-2 border-muted space-y-2 pb-2">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Percent className="h-3.5 w-3.5" />
                      <span>Surcharge (optional)</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Surcharge %</Label>
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          step="0.01"
                          placeholder="0"
                          value={surcharge?.percentage || ""}
                          onChange={(e) => updateSurcharge(method.key, "percentage", e.target.value)}
                          className="h-8 text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Label</Label>
                        <Input
                          placeholder={`${method.label} surcharge`}
                          value={surcharge?.label || ""}
                          onChange={(e) => updateSurcharge(method.key, "label", e.target.value)}
                          className="h-8 text-sm"
                        />
                      </div>
                    </div>
                    {surcharge?.percentage > 0 && (
                      <p className="text-xs text-muted-foreground">
                        A {surcharge.percentage}% surcharge will be added when this payment method is selected
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Stripe Connect */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5" />
            {t("settings.stripeConnect", "Stripe Connect")}
          </CardTitle>
          <CardDescription>
            {t(
              "settings.stripeConnectDesc",
              "Connect your Stripe account to accept online payments from clients during pickup and return"
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loadingStripe ? (
            <div className="flex items-center gap-2 py-4">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-sm text-muted-foreground">Checking Stripe status...</span>
            </div>
          ) : stripeStatus?.connected ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-4 rounded-lg bg-green-50 border border-green-200 dark:bg-green-950/20 dark:border-green-800">
                <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
                <div className="flex-1">
                  <p className="font-medium text-green-800 dark:text-green-200">Stripe Connected</p>
                  {stripeStatus.business_profile?.name && (
                    <p className="text-sm text-green-600 dark:text-green-400">
                      {stripeStatus.business_profile.name}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {stripeStatus.charges_enabled ? (
                    <Badge variant="outline" className="border-green-300 text-green-700">
                      Charges Enabled
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="border-amber-300 text-amber-700">
                      Setup Incomplete
                    </Badge>
                  )}
                </div>
              </div>

              {!stripeStatus.onboarding_complete && (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-amber-50 border border-amber-200 dark:bg-amber-950/20 dark:border-amber-800">
                  <XCircle className="h-4 w-4 text-amber-600 shrink-0" />
                  <p className="text-sm text-amber-700 dark:text-amber-300 flex-1">
                    Your Stripe account setup is not complete. Please finish the onboarding process.
                  </p>
                  <Button size="sm" variant="outline" onClick={handleConnectStripe} disabled={connectingStripe}>
                    {connectingStripe ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
                    <span className="ml-1">Continue Setup</span>
                  </Button>
                </div>
              )}

              <Separator />

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Account ID</p>
                  <p className="text-xs text-muted-foreground font-mono">{stripeStatus.accountId}</p>
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleDisconnectStripe}
                  disabled={disconnectingStripe}
                >
                  {disconnectingStripe ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Unplug className="h-4 w-4" />
                  )}
                  <span className="ml-1">Disconnect</span>
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-4 rounded-lg bg-muted/50 border">
                <XCircle className="h-5 w-5 text-muted-foreground shrink-0" />
                <div className="flex-1">
                  <p className="font-medium">No Stripe Account Connected</p>
                  <p className="text-sm text-muted-foreground">
                    Connect your Stripe account to start accepting online payments from your clients.
                  </p>
                </div>
              </div>

              <Button onClick={handleConnectStripe} disabled={connectingStripe} className="w-full">
                {connectingStripe ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Zap className="h-4 w-4 mr-2" />
                )}
                Connect Stripe Account
              </Button>

              <p className="text-xs text-muted-foreground text-center">
                You'll be redirected to Stripe to create or connect your account. No API keys needed.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
