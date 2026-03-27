import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useTenantWithVehicleCount } from "@/hooks/use-tenants";
import { useGeneratePlatformInvoice, getUnitPrice, formatInvoiceAmount } from "@/hooks/use-platform-invoices";
import { Loader2 } from "lucide-react";
import { format } from "date-fns";

const MARKETING_PACKAGES = [
  { label: "Basic Marketing", price: 295 },
  { label: "Standard Marketing", price: 495 },
  { label: "Premium Marketing", price: 795 },
];

interface GenerateInvoiceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function GenerateInvoiceDialog({ open, onOpenChange }: GenerateInvoiceDialogProps) {
  const { data: tenants = [] } = useTenantWithVehicleCount();
  const generateInvoice = useGeneratePlatformInvoice();

  const [tenantId, setTenantId] = useState("");
  const [periodStart, setPeriodStart] = useState(format(new Date(), "yyyy-MM-01"));
  const [periodEnd, setPeriodEnd] = useState(format(new Date(), "yyyy-MM-dd"));
  const [includeMarketing, setIncludeMarketing] = useState(false);
  const [marketingPackage, setMarketingPackage] = useState<string>("");

  const [customVehicleCount, setCustomVehicleCount] = useState<number | null>(null);

  const selectedTenant = tenants.find((t) => t.id === tenantId);
  const peakVehicleCount = selectedTenant?.vehicle_count || 0;
  const vehicleCount = customVehicleCount ?? peakVehicleCount;
  const currency = (selectedTenant as any)?.billing_currency || "USD";
  const unitPrice = getUnitPrice(currency);
  const vehicleTotal = vehicleCount * unitPrice;
  const selectedMarketing = MARKETING_PACKAGES.find((p) => p.label === marketingPackage);
  const marketingPrice = includeMarketing && selectedMarketing ? selectedMarketing.price : 0;
  const total = vehicleTotal + marketingPrice;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (includeMarketing && !marketingPackage) {
      return;
    }
    await generateInvoice.mutateAsync({
      tenant_id: tenantId,
      billing_period_start: periodStart,
      billing_period_end: periodEnd,
      marketing_label: includeMarketing && selectedMarketing ? selectedMarketing.label : undefined,
      marketing_amount: includeMarketing && selectedMarketing ? selectedMarketing.price : undefined,
      vehicle_count_override: vehicleCount,
    });
    onOpenChange(false);
    setTenantId("");
    setCustomVehicleCount(null);
    setIncludeMarketing(false);
    setMarketingPackage("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Generate Platform Invoice</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Tenant</Label>
            <Select value={tenantId} onValueChange={(v) => { setTenantId(v); setCustomVehicleCount(null); }}>
              <SelectTrigger><SelectValue placeholder="Select tenant" /></SelectTrigger>
              <SelectContent>
                {tenants.filter((t) => (t as any).subscription_status !== "demo").map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name} ({t.vehicle_count} vehicles · {(t as any).billing_currency || "USD"})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Period Start</Label>
              <Input type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label>Period End</Label>
              <Input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} required />
            </div>
          </div>

          {tenantId && (
            <div className="space-y-2">
              <Label>Vehicle Count</Label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={0}
                  value={vehicleCount}
                  onChange={(e) => setCustomVehicleCount(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-32"
                />
                {customVehicleCount !== null && customVehicleCount !== peakVehicleCount && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setCustomVehicleCount(null)}
                  >
                    Reset to peak ({peakVehicleCount})
                  </Button>
                )}
                <span className="text-xs text-muted-foreground">Peak: {peakVehicleCount}</span>
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Checkbox
                id="include-marketing"
                checked={includeMarketing}
                onCheckedChange={(v) => {
                  setIncludeMarketing(!!v);
                  if (!v) setMarketingPackage("");
                }}
              />
              <Label htmlFor="include-marketing">Add Marketing Service</Label>
            </div>
            {includeMarketing && (
              <Select value={marketingPackage} onValueChange={setMarketingPackage}>
                <SelectTrigger><SelectValue placeholder="Select marketing package" /></SelectTrigger>
                <SelectContent>
                  {MARKETING_PACKAGES.map((p) => (
                    <SelectItem key={p.label} value={p.label}>
                      {p.label} — {formatInvoiceAmount(p.price, "XCG")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {tenantId && (
            <div className="rounded-lg border p-4 space-y-2 bg-muted/50">
              <div className="flex justify-between text-sm">
                <span>Currency</span>
                <span className="font-medium">{currency}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Vehicles (peak count)</span>
                <span className="font-medium">{vehicleCount}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Rate per vehicle</span>
                <span className="font-medium">{formatInvoiceAmount(unitPrice, currency)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Vehicle subtotal</span>
                <span className="font-medium">{formatInvoiceAmount(vehicleTotal, currency)}</span>
              </div>
              {includeMarketing && selectedMarketing && (
                <div className="flex justify-between text-sm">
                  <span>{selectedMarketing.label}</span>
                  <span className="font-medium">{formatInvoiceAmount(marketingPrice, "XCG")}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-semibold border-t pt-2">
                <span>Total</span>
                <span>{formatInvoiceAmount(total, currency)}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Note: Invoice will use peak vehicle count from daily snapshots for the selected period.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!tenantId || generateInvoice.isPending}>
              {generateInvoice.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Generate Invoice
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
