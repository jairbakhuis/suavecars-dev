import { useState, useMemo } from "react";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { CalendarIcon, Download } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useAllMaintenance } from "@/hooks/use-maintenance";
import { useAllVehicleRoadTax } from "@/hooks/use-vehicle-road-tax";
import { useAllVehiclePeriodicInspections } from "@/hooks/use-vehicle-periodic-inspections";
import { useAllVehicleInsurance } from "@/hooks/use-vehicle-insurance";
import { EXPENSE_EXPORT_FORMATS } from "@/lib/export";
import { toast } from "sonner";

interface ExportExpensesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currencyCode: string;
}

export function ExportExpensesDialog({
  open,
  onOpenChange,
  currencyCode,
}: ExportExpensesDialogProps) {
  const [startDate, setStartDate] = useState<Date>(startOfMonth(new Date()));
  const [endDate, setEndDate] = useState<Date>(endOfMonth(new Date()));
  const [formatId, setFormatId] = useState(EXPENSE_EXPORT_FORMATS[0].id);

  const { data: maintenance = [] } = useAllMaintenance();
  const { data: roadTax = [] } = useAllVehicleRoadTax();
  const { data: periodicInspections = [] } = useAllVehiclePeriodicInspections();
  const { data: insurance = [] } = useAllVehicleInsurance();

  const filtered = useMemo(() => {
    const inRange = (dateStr: string) => {
      const d = new Date(dateStr);
      return d >= startDate && d <= endDate;
    };
    return {
      maintenance: maintenance.filter((m) => inRange(m.service_date)),
      roadTax: roadTax.filter((rt) => inRange(rt.payment_date)),
      periodicInspections: periodicInspections.filter((pi) => inRange(pi.inspection_date)),
      insurance: insurance.filter((ins) => inRange(ins.start_date)),
    };
  }, [maintenance, roadTax, periodicInspections, insurance, startDate, endDate]);

  const totalCount =
    filtered.maintenance.length +
    filtered.roadTax.length +
    filtered.periodicInspections.length +
    filtered.insurance.length;

  const selectedFormat =
    EXPENSE_EXPORT_FORMATS.find((f) => f.id === formatId) ?? EXPENSE_EXPORT_FORMATS[0];

  const handleExport = () => {
    if (totalCount === 0) {
      toast.error("No expenses found in the selected date range");
      return;
    }
    selectedFormat.exportFn(filtered, currencyCode);
    toast.success(`Exported ${totalCount} expense records as CSV`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Export Expenses</DialogTitle>
          <DialogDescription>
            Select a date range and format to export fleet expenses (maintenance, road tax, inspections, insurance).
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          {/* Date Range */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Start Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !startDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {startDate ? format(startDate, "PPP") : "Pick a date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={startDate}
                    onSelect={(d) => d && setStartDate(d)}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-2">
              <Label>End Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !endDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {endDate ? format(endDate, "PPP") : "Pick a date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={endDate}
                    onSelect={(d) => d && setEndDate(d)}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          {/* Format Selector */}
          <div className="space-y-2">
            <Label>Export Format</Label>
            <Select value={formatId} onValueChange={setFormatId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXPENSE_EXPORT_FORMATS.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Count Preview */}
          <div className="rounded-lg bg-muted p-3 text-center">
            <span className="text-2xl font-bold">{totalCount}</span>
            <p className="text-sm text-muted-foreground">
              expense {totalCount === 1 ? "record" : "records"} in selected period
            </p>
            {totalCount > 0 && (
              <div className="mt-2 flex flex-wrap justify-center gap-2 text-xs text-muted-foreground">
                {filtered.maintenance.length > 0 && (
                  <span>{filtered.maintenance.length} maintenance</span>
                )}
                {filtered.roadTax.length > 0 && (
                  <span>{filtered.roadTax.length} road tax</span>
                )}
                {filtered.periodicInspections.length > 0 && (
                  <span>{filtered.periodicInspections.length} inspections</span>
                )}
                {filtered.insurance.length > 0 && (
                  <span>{filtered.insurance.length} insurance</span>
                )}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleExport} disabled={totalCount === 0}>
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
