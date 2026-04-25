import { useMemo, useState } from "react";
import { useFleetFinancials, FleetVehicleRow } from "@/hooks/use-vehicle-financials";
import { useCurrency } from "@/hooks/use-currency";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Wallet, TrendingUp, Wrench, Scale, ArrowUp, ArrowDown } from "lucide-react";

type SortKey =
  | "vehicle"
  | "purchasePrice"
  | "currentValue"
  | "totalRevenue"
  | "totalMaintenanceCost"
  | "netPosition"
  | "sellRecommended";

export function FleetEconomicsTab() {
  const { format: fmt } = useCurrency();
  const { rows, totals, isLoading } = useFleetFinancials();
  const [sortKey, setSortKey] = useState<SortKey>("netPosition");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const sortedRows = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      let av: number | string = 0;
      let bv: number | string = 0;
      switch (sortKey) {
        case "vehicle":
          av = `${a.vehicle.car_models?.brand ?? ""} ${a.vehicle.car_models?.model ?? ""}`;
          bv = `${b.vehicle.car_models?.brand ?? ""} ${b.vehicle.car_models?.model ?? ""}`;
          break;
        case "purchasePrice":
          av = a.metrics.purchasePrice ?? 0;
          bv = b.metrics.purchasePrice ?? 0;
          break;
        case "currentValue":
          av = a.metrics.currentValue ?? 0;
          bv = b.metrics.currentValue ?? 0;
          break;
        case "totalRevenue":
          av = a.metrics.totalRevenue;
          bv = b.metrics.totalRevenue;
          break;
        case "totalMaintenanceCost":
          av = a.metrics.totalMaintenanceCost;
          bv = b.metrics.totalMaintenanceCost;
          break;
        case "netPosition":
          av = a.metrics.netPosition;
          bv = b.metrics.netPosition;
          break;
        case "sellRecommended":
          av = a.metrics.sellRecommended ? 1 : 0;
          bv = b.metrics.sellRecommended ? 1 : 0;
          break;
      }
      if (typeof av === "string" && typeof bv === "string") {
        return sortDir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortDir === "asc"
        ? Number(av) - Number(bv)
        : Number(bv) - Number(av);
    });
    return copy;
  }, [rows, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const SortHeader = ({ k, label, align = "left" }: { k: SortKey; label: string; align?: "left" | "right" }) => (
    <TableHead className={align === "right" ? "text-right" : ""}>
      <button
        onClick={() => toggleSort(k)}
        className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
      >
        {label}
        {sortKey === k && (sortDir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </button>
    </TableHead>
  );

  if (isLoading) {
    return (
      <div className="flex h-48 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Fleet Value (est. book)"
          value={fmt(totals.fleetValue)}
          subtitle={`${rows.length} vehicles`}
          icon={Wallet}
        />
        <StatCard
          title="Total Revenue"
          value={fmt(totals.totalRevenue)}
          subtitle="Paid rental invoices"
          icon={TrendingUp}
        />
        <StatCard
          title="Total Costs"
          value={fmt(totals.totalCosts + totals.totalDepreciation)}
          subtitle={`Maint ${fmt(totals.totalCosts)} + dep ${fmt(totals.totalDepreciation)}`}
          icon={Wrench}
        />
        <StatCard
          title="Net Position"
          value={`${totals.netPosition >= 0 ? "+" : ""}${fmt(totals.netPosition)}`}
          subtitle={
            totals.sellRecommendedCount > 0
              ? `${totals.sellRecommendedCount} sell recommended`
              : "All within thresholds"
          }
          icon={Scale}
        />
      </div>

      {/* Per-vehicle table */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Per-Vehicle Performance</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <SortHeader k="vehicle" label="Vehicle" />
                <SortHeader k="purchasePrice" label="Purchase" align="right" />
                <SortHeader k="currentValue" label="Book Value" align="right" />
                <SortHeader k="totalRevenue" label="Revenue" align="right" />
                <SortHeader k="totalMaintenanceCost" label="Maintenance" align="right" />
                <SortHeader k="netPosition" label="Net" align="right" />
                <SortHeader k="sellRecommended" label="Status" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    No vehicles in fleet.
                  </TableCell>
                </TableRow>
              ) : (
                sortedRows.map((row) => <FleetRow key={row.vehicle.id} row={row} fmt={fmt} />)
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function FleetRow({ row, fmt }: { row: FleetVehicleRow; fmt: (n: number) => string }) {
  const v = row.vehicle;
  const m = row.metrics;
  const name = v.car_models ? `${v.car_models.brand} ${v.car_models.model}` : "Unknown";
  const netPositive = m.netPosition >= 0;
  return (
    <TableRow>
      <TableCell>
        <div className="space-y-0.5">
          <p className="font-medium text-sm">{name}</p>
          <p className="text-xs text-muted-foreground">{v.license_plate}</p>
        </div>
      </TableCell>
      <TableCell className="text-right text-sm">
        {m.purchasePrice ? fmt(m.purchasePrice) : "-"}
      </TableCell>
      <TableCell className="text-right text-sm">
        {m.currentValue !== null ? fmt(m.currentValue) : "-"}
      </TableCell>
      <TableCell className="text-right text-sm">{fmt(m.totalRevenue)}</TableCell>
      <TableCell className="text-right text-sm">{fmt(m.totalMaintenanceCost)}</TableCell>
      <TableCell className={`text-right text-sm font-semibold ${netPositive ? "text-emerald-600" : "text-destructive"}`}>
        {netPositive ? "+" : ""}
        {fmt(m.netPosition)}
      </TableCell>
      <TableCell>
        {m.sellRecommended ? (
          <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 border border-amber-500/30">
            🚗 Sell
          </span>
        ) : v.status === "sold" ? (
          <span className="text-xs text-muted-foreground">Sold</span>
        ) : (
          <span className="text-xs text-muted-foreground">OK</span>
        )}
      </TableCell>
    </TableRow>
  );
}
