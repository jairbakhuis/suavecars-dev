import { useState } from "react";
import { Vehicle } from "@/hooks/use-vehicles";
import { useVehicleFinancials } from "@/hooks/use-vehicle-financials";
import { useCurrency } from "@/hooks/use-currency";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { format } from "date-fns";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Wrench,
  AlertTriangle,
  Car,
} from "lucide-react";
import { VehicleSaleWizardDialog } from "./VehicleSaleWizardDialog";

interface Props {
  vehicle: Vehicle;
}

export function VehicleFinancialOverviewTab({ vehicle }: Props) {
  const { format: fmt } = useCurrency();
  const { metrics, maintenanceList, isLoading } = useVehicleFinancials(vehicle);
  const [saleOpen, setSaleOpen] = useState(false);

  if (isLoading || !metrics) {
    return (
      <div className="flex h-48 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
      </div>
    );
  }

  if (!metrics.purchasePrice) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-muted-foreground space-y-2">
          <Wallet className="h-8 w-8 mx-auto opacity-50" />
          <p>No purchase information set for this vehicle.</p>
          <p className="text-xs">
            Add purchase price, date, residual value, and depreciation period in the vehicle form
            to enable financial tracking.
          </p>
        </CardContent>
      </Card>
    );
  }

  const netPositive = metrics.netPosition >= 0;

  // Build cumulative timeline
  const timeline = [...maintenanceList]
    .filter((m) => m.maintenance_type === "preventive" || m.maintenance_type === "repair")
    .sort((a, b) => a.service_date.localeCompare(b.service_date));
  let cum = 0;
  const timelineWithCum = timeline.map((m) => {
    cum += Number(m.cost || 0);
    return { ...m, cumulative: cum };
  });

  return (
    <div className="space-y-4">
      {/* Sell-recommended banner */}
      {metrics.sellRecommended && (
        <Card className="border-warning bg-warning/10">
          <CardContent className="py-4 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="text-2xl">🚗</span>
              <div>
                <p className="font-semibold text-sm">SELL RECOMMENDED</p>
                <p className="text-xs text-muted-foreground">
                  This vehicle has crossed one or more sell thresholds. Consider listing it for sale.
                </p>
                {metrics.sellReasons.length > 0 && (
                  <ul className="mt-2 text-xs space-y-0.5 list-disc list-inside">
                    {metrics.sellReasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <Button size="sm" variant="outline" onClick={() => setSaleOpen(true)}>
              Mark as Listed for Sale
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Asset Summary */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Wallet className="h-4 w-4" /> Asset Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Purchase price" value={fmt(metrics.purchasePrice ?? 0)} />
            <Row
              label="Purchase date"
              value={metrics.purchaseDate ? format(new Date(metrics.purchaseDate), "MMM d, yyyy") : "-"}
            />
            <Row label="Years owned" value={metrics.yearsOwned.toFixed(1)} />
            <Separator />
            <Row label="Annual depreciation" value={fmt(metrics.annualDepreciation)} />
            <Row label="Total depreciation" value={fmt(metrics.totalDepreciation)} />
            <Row label="Residual value" value={fmt(metrics.residualValue ?? 0)} />
            <Separator />
            <Row
              label="Current book value"
              value={fmt(metrics.currentValue ?? 0)}
              highlight
            />
          </CardContent>
        </Card>

        {/* Revenue */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-500" /> Revenue Generated
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Total rental revenue" value={fmt(metrics.totalRevenue)} highlight />
            <Row label="Paid rentals" value={String(metrics.rentalCount)} />
            <Separator />
            <Row
              label="Avg revenue / rental"
              value={fmt(metrics.rentalCount > 0 ? metrics.totalRevenue / metrics.rentalCount : 0)}
            />
            {metrics.purchasePrice && metrics.purchasePrice > 0 && (
              <Row
                label="Revenue / purchase price"
                value={`${((metrics.totalRevenue / metrics.purchasePrice) * 100).toFixed(1)}%`}
              />
            )}
          </CardContent>
        </Card>

        {/* Costs */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Wrench className="h-4 w-4 text-amber-500" /> Maintenance Costs
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Total maintenance cost" value={fmt(metrics.totalMaintenanceCost)} highlight />
            <Row
              label="% of purchase price"
              value={`${metrics.maintenancePctOfPurchase.toFixed(1)}%`}
            />
            <Row label="Records" value={String(timeline.length)} />
          </CardContent>
        </Card>

        {/* Net position */}
        <Card className={netPositive ? "border-emerald-500/30" : "border-destructive/30"}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              {netPositive ? (
                <TrendingUp className="h-4 w-4 text-emerald-500" />
              ) : (
                <TrendingDown className="h-4 w-4 text-destructive" />
              )}
              Net Position
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Revenue" value={fmt(metrics.totalRevenue)} />
            <Row label="− Maintenance" value={`− ${fmt(metrics.totalMaintenanceCost)}`} />
            <Row label="− Depreciation" value={`− ${fmt(metrics.totalDepreciation)}`} />
            <Separator />
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Net</span>
              <span
                className={`text-base font-bold ${netPositive ? "text-emerald-600" : "text-destructive"}`}
              >
                {netPositive ? "+" : ""}
                {fmt(metrics.netPosition)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Maintenance Timeline */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Wrench className="h-4 w-4" /> Maintenance Timeline
          </CardTitle>
        </CardHeader>
        <CardContent>
          {timelineWithCum.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              No maintenance records yet.
            </p>
          ) : (
            <ScrollArea className="max-h-[300px] pr-4">
              <div className="space-y-2">
                {timelineWithCum.map((m, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between text-sm border-b pb-2 last:border-0"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{m.description}</p>
                      <p className="text-xs text-muted-foreground">
                        {format(new Date(m.service_date), "MMM d, yyyy")}
                      </p>
                    </div>
                    <div className="text-right shrink-0 ml-3">
                      <p className="font-medium">{fmt(Number(m.cost || 0))}</p>
                      <p className="text-xs text-muted-foreground">
                        cum {fmt(m.cumulative)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      <VehicleSaleWizardDialog
        vehicle={vehicle}
        open={saleOpen}
        onOpenChange={setSaleOpen}
        prefillAmount={metrics.currentValue}
      />
    </div>
  );
}

function Row({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-muted-foreground">{label}</span>
      <span className={highlight ? "font-semibold" : ""}>{value}</span>
    </div>
  );
}
