import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTenantWithVehicleCount } from "@/hooks/use-tenants";
import { useGeneratePlatformInvoice, getUnitPrice } from "@/hooks/use-platform-invoices";
import { Loader2 } from "lucide-react";
import { format } from "date-fns";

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

  const selectedTenant = tenants.find((t) => t.id === tenantId);
  const vehicleCount = selectedTenant?.vehicle_count || 0;
  const unitPrice = getUnitPrice(vehicleCount);
  const total = vehicleCount * unitPrice;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await generateInvoice.mutateAsync({
      tenant_id: tenantId,
      billing_period_start: periodStart,
      billing_period_end: periodEnd,
    });
    onOpenChange(false);
    setTenantId("");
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
            <Select value={tenantId} onValueChange={setTenantId}>
              <SelectTrigger><SelectValue placeholder="Select tenant" /></SelectTrigger>
              <SelectContent>
                {tenants.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name} ({t.vehicle_count} vehicles)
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
            <div className="rounded-lg border p-4 space-y-2 bg-muted/50">
              <div className="flex justify-between text-sm">
                <span>Vehicles</span>
                <span className="font-medium">{vehicleCount}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Rate per vehicle</span>
                <span className="font-medium">${unitPrice.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm font-semibold border-t pt-2">
                <span>Total</span>
                <span>${total.toFixed(2)}</span>
              </div>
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
