import { useState, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { useTenant } from "@/contexts/TenantContext";
import { supabase } from "@/integrations/supabase/client";
import { useTestZohoConnection, useBulkSyncToZoho, useSyncPaymentsToZoho } from "@/hooks/use-zoho-sync";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  XCircle,
  Loader2,
  Unplug,
  ExternalLink,
  BookOpen,
  Plug,
  RefreshCw,
  Zap,
  AlertTriangle,
  Save,
} from "lucide-react";

interface ZohoStatus {
  connected: boolean;
  organization_id?: string;
  connected_at?: string;
  last_sync_at?: string;
  region?: string;
}

const ZOHO_REGIONS = [
  { value: "com", label: "United States (.com)" },
  { value: "eu", label: "Europe (.eu)" },
  { value: "in", label: "India (.in)" },
];

export function IntegrationsSettingsTab() {
  const { t } = useTranslation();
  const { tenantId } = useTenant();
  const [searchParams] = useSearchParams();

  // Check if zoho_export_currency is configured for this tenant
  const { data: tenantData } = useQuery({
    queryKey: ["tenant-zoho-export-currency", tenantId],
    queryFn: async () => {
      if (!tenantId) return null;
      const { data, error } = await supabase
        .from("tenants" as any)
        .select("zoho_export_currency")
        .eq("id", tenantId)
        .single();
      if (error) return null;
      return data as unknown as { zoho_export_currency: string | null } | null;
    },
    enabled: !!tenantId,
  });
  const zohoExportCurrencyMissing = !tenantData?.zoho_export_currency;

  const [zohoStatus, setZohoStatus] = useState<ZohoStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [showDisconnectDialog, setShowDisconnectDialog] = useState(false);
  const [selectedRegion, setSelectedRegion] = useState("com");
  const [zohoTaxName, setZohoTaxName] = useState("");
  const [savingTaxName, setSavingTaxName] = useState(false);

  const testConnection = useTestZohoConnection();
  const bulkSync = useBulkSyncToZoho();
  const syncPayments = useSyncPaymentsToZoho();

  // Fetch Zoho tax name setting
  useEffect(() => {
    if (!tenantId) return;
    supabase
      .from("business_settings")
      .select("value")
      .eq("tenant_id", tenantId)
      .eq("key", "zoho_tax_name")
      .maybeSingle()
      .then(({ data }) => {
        if (data?.value) setZohoTaxName(data.value);
      });
  }, [tenantId]);

  const handleSaveZohoTaxName = async () => {
    if (!tenantId) return;
    setSavingTaxName(true);
    try {
      const { data: existing } = await supabase
        .from("business_settings")
        .select("id")
        .eq("tenant_id", tenantId)
        .eq("key", "zoho_tax_name")
        .maybeSingle();

      if (existing) {
        await supabase
          .from("business_settings")
          .update({ value: zohoTaxName.trim() })
          .eq("id", existing.id);
      } else {
        await supabase.from("business_settings").insert({
          tenant_id: tenantId,
          key: "zoho_tax_name",
          value: zohoTaxName.trim(),
          label: "Zoho Tax Name",
          description: "Tax name as configured in Zoho Books (e.g. OB 7%)",
        });
      }
      toast.success("Zoho tax name saved");
    } catch {
      toast.error("Failed to save Zoho tax name");
    } finally {
      setSavingTaxName(false);
    }
  };

  const fetchStatus = useCallback(async () => {
    if (!tenantId) return;
    setLoadingStatus(true);
    try {
      const { data, error } = await supabase.functions.invoke(
        "zoho-token-refresh",
        { body: { tenantId, action: "status" } }
      );
      if (error) throw error;
      setZohoStatus(data);
      if (data?.region) setSelectedRegion(data.region);
    } catch (err) {
      console.error("Failed to fetch Zoho status:", err);
      setZohoStatus({ connected: false });
    } finally {
      setLoadingStatus(false);
    }
  }, [tenantId]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  // Listen for popup message or URL param
  useEffect(() => {
    if (searchParams.get("zoho") === "connected") {
      toast.success("Zoho Books connected successfully!");
      fetchStatus();
      const url = new URL(window.location.href);
      url.searchParams.delete("zoho");
      window.history.replaceState({}, "", url.toString());
    }

    const handler = (event: MessageEvent) => {
      if (event.data?.type === "zoho-connected") {
        toast.success("Zoho Books connected successfully!");
        fetchStatus();
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [searchParams, fetchStatus]);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const { data, error } = await supabase.functions.invoke(
        "zoho-oauth-callback",
        {
          body: {
            tenantId,
            region: selectedRegion,
            redirectUri: window.location.href.split("?")[0],
          },
        }
      );
      if (error) throw error;
      if (data?.url) {
        const popup = window.open(data.url, "_blank", "noopener,noreferrer,width=600,height=700");
        if (!popup) {
          window.location.assign(data.url);
        }
      }
    } catch (err) {
      console.error("Failed to start Zoho OAuth:", err);
      toast.error("Failed to start Zoho connection");
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    try {
      const { data, error } = await supabase.functions.invoke(
        "zoho-token-refresh",
        { body: { tenantId, action: "disconnect" } }
      );
      if (error) throw error;
      setZohoStatus({ connected: false });
      toast.success("Zoho Books disconnected");
    } catch (err) {
      console.error("Failed to disconnect Zoho:", err);
      toast.error("Failed to disconnect Zoho Books");
    } finally {
      setDisconnecting(false);
      setShowDisconnectDialog(false);
    }
  };

  const handleTestConnection = async () => {
    const result = await testConnection.mutateAsync();
    if (result.success) {
      toast.success(`Connection verified! Organization: ${result.organization_name}`);
    } else if (result.expired) {
      toast.error("Connection expired. Please reconnect Zoho Books.");
      setZohoStatus({ ...zohoStatus!, connected: false });
    } else {
      toast.error(`Connection test failed: ${result.error}`);
    }
  };

  const handleBulkSync = () => {
    bulkSync.mutate();
  };

  const handleSyncPayments = () => {
    syncPayments.mutate();
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" />
            Zoho Books
          </CardTitle>
          <CardDescription>
            Connect your Zoho Books account to automatically sync invoices,
            contacts, and payments.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loadingStatus ? (
            <div className="flex items-center gap-2 py-4">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-sm text-muted-foreground">
                Checking connection status...
              </span>
            </div>
          ) : zohoStatus?.connected ? (
            <div className="space-y-4">
              {/* Warning if zoho export currency not configured */}
              {zohoExportCurrencyMissing && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 dark:bg-amber-950/20 dark:border-amber-800">
                  <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                  <p className="text-sm text-amber-700 dark:text-amber-400">
                    Zoho export currency has not been configured. Invoice syncing is blocked. Please contact support.
                  </p>
                </div>
              )}
              {/* Connected state */}
              <div className="flex items-center gap-3 p-4 rounded-lg bg-green-50 border border-green-200 dark:bg-green-950/20 dark:border-green-800">
                <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
                <div className="flex-1">
                  <p className="font-medium text-green-800 dark:text-green-200">
                    Zoho Books Connected
                  </p>
                  <p className="text-sm text-green-600 dark:text-green-400">
                    Organization: {zohoStatus.organization_id}
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className="border-green-300 text-green-700"
                >
                  Active
                </Badge>
              </div>

              {/* Connection details */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground">Region</p>
                  <p className="font-medium">
                    {ZOHO_REGIONS.find((r) => r.value === zohoStatus.region)
                      ?.label || zohoStatus.region}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Connected</p>
                  <p className="font-medium">
                    {zohoStatus.connected_at
                      ? new Date(zohoStatus.connected_at).toLocaleDateString()
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Last Synced</p>
                  <p className="font-medium">
                    {zohoStatus.last_sync_at
                      ? new Date(zohoStatus.last_sync_at).toLocaleString()
                      : "Never"}
                  </p>
                </div>
              </div>

              <Separator />

              {/* Zoho Tax Name */}
              <div className="space-y-2">
                <Label htmlFor="zoho-tax-name">Zoho Tax Name</Label>
                <div className="flex items-center gap-2 max-w-xs">
                  <Input
                    id="zoho-tax-name"
                    value={zohoTaxName}
                    onChange={(e) => setZohoTaxName(e.target.value)}
                    placeholder="e.g. OB 7%"
                  />
                  <Button
                    size="sm"
                    onClick={handleSaveZohoTaxName}
                    disabled={savingTaxName}
                  >
                    {savingTaxName ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Enter the exact tax name from Zoho Books → Settings → Taxes. This tax will be applied to all synced invoice line items. Leave empty to skip tax.
                </p>
              </div>

              <Separator />

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleTestConnection}
                  disabled={testConnection.isPending}
                >
                  {testConnection.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-1" />
                  ) : (
                    <Plug className="h-4 w-4 mr-1" />
                  )}
                  Test Connection
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleBulkSync}
                  disabled={bulkSync.isPending}
                >
                  {bulkSync.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-1" />
                  ) : (
                    <Zap className="h-4 w-4 mr-1" />
                  )}
                  {bulkSync.isPending ? "Syncing..." : "Sync All Unsynced Invoices"}
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSyncPayments}
                  disabled={syncPayments.isPending}
                  title="Push missing customer payments for invoices that are paid in SuaveCars but still show an open balance in Zoho Books"
                >
                  {syncPayments.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-1" />
                  ) : (
                    <RefreshCw className="h-4 w-4 mr-1" />
                  )}
                  {syncPayments.isPending ? "Recording..." : "Sync Missing Payments"}
                </Button>

                <div className="flex-1" />

                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setShowDisconnectDialog(true)}
                  disabled={disconnecting}
                >
                  {disconnecting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Unplug className="h-4 w-4" />
                  )}
                  <span className="ml-1">Disconnect</span>
                </Button>
              </div>

              {/* Bulk sync results */}
              {bulkSync.data && (
                <div className="rounded-lg border p-3 text-sm space-y-1">
                  <p className="font-medium">
                    Invoice sync: {bulkSync.data.synced} synced, {bulkSync.data.failed} failed out of {bulkSync.data.total}
                  </p>
                  {bulkSync.data.errors.length > 0 && (
                    <ul className="text-destructive text-xs space-y-0.5">
                      {bulkSync.data.errors.slice(0, 5).map((e, i) => (
                        <li key={i}>• {e.invoice_number}: {e.error}</li>
                      ))}
                      {bulkSync.data.errors.length > 5 && (
                        <li>...and {bulkSync.data.errors.length - 5} more</li>
                      )}
                    </ul>
                  )}
                </div>
              )}

              {/* Payment sync results */}
              {syncPayments.data && (
                <div className="rounded-lg border p-3 text-sm space-y-1">
                  <p className="font-medium">
                    Payment sync: {syncPayments.data.synced} recorded, {syncPayments.data.failed} failed out of {syncPayments.data.total}
                  </p>
                  {syncPayments.data.errors.length > 0 && (
                    <ul className="text-destructive text-xs space-y-0.5">
                      {syncPayments.data.errors.slice(0, 5).map((e, i) => (
                        <li key={i}>• {e.invoice_number}: {e.error}</li>
                      ))}
                      {syncPayments.data.errors.length > 5 && (
                        <li>...and {syncPayments.data.errors.length - 5} more</li>
                      )}
                    </ul>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Not connected state */}
              <div className="flex items-center gap-3 p-4 rounded-lg bg-muted/50 border">
                <XCircle className="h-5 w-5 text-muted-foreground shrink-0" />
                <div className="flex-1">
                  <p className="font-medium">Not Connected</p>
                  <p className="text-sm text-muted-foreground">
                    Connect your Zoho Books account to automatically sync
                    invoices and contacts.
                  </p>
                </div>
              </div>

              {/* Region selector */}
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  Zoho Data Center Region
                </label>
                <Select
                  value={selectedRegion}
                  onValueChange={setSelectedRegion}
                >
                  <SelectTrigger className="w-full max-w-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ZOHO_REGIONS.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Select the region where your Zoho account is hosted
                </p>
              </div>

              <Button
                onClick={handleConnect}
                disabled={connecting}
                className="w-full"
              >
                {connecting ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <ExternalLink className="h-4 w-4 mr-2" />
                )}
                Connect Zoho Books
              </Button>

              <p className="text-xs text-muted-foreground text-center">
                You'll be redirected to Zoho to authorize access. We request
                read/write access to invoices, contacts, and settings.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Disconnect confirmation dialog */}
      <AlertDialog
        open={showDisconnectDialog}
        onOpenChange={setShowDisconnectDialog}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect Zoho Books?</AlertDialogTitle>
            <AlertDialogDescription>
              Disconnecting will stop all automatic syncing. Existing synced
              invoices in Zoho Books will not be affected. Continue?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDisconnect}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {disconnecting ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Disconnect
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
