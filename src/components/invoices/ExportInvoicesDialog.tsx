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
import { Invoice } from "@/hooks/use-invoices";
import { EXPORT_FORMATS } from "@/lib/export";
import { toast } from "sonner";

interface ExportInvoicesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoices: Invoice[];
  currencyCode: string;
}

export function ExportInvoicesDialog({
  open,
  onOpenChange,
  invoices,
  currencyCode,
}: ExportInvoicesDialogProps) {
  const [startDate, setStartDate] = useState<Date>(startOfMonth(new Date()));
  const [endDate, setEndDate] = useState<Date>(endOfMonth(new Date()));
  const [formatId, setFormatId] = useState(EXPORT_FORMATS[0].id);

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const created = new Date(inv.created_at);
      return created >= startDate && created <= endDate;
    });
  }, [invoices, startDate, endDate]);

  const selectedFormat = EXPORT_FORMATS.find((f) => f.id === formatId) ?? EXPORT_FORMATS[0];

  const handleExport = () => {
    if (filteredInvoices.length === 0) {
      toast.error("No invoices found in the selected date range");
      return;
    }
    selectedFormat.exportFn(filteredInvoices, currencyCode);
    toast.success(`Exported ${filteredInvoices.length} invoices as CSV`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Export Invoices</DialogTitle>
          <DialogDescription>
            Select a date range and format to export your invoices.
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
                {EXPORT_FORMATS.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Invoice Count Preview */}
          <div className="rounded-lg bg-muted p-3 text-center">
            <span className="text-2xl font-bold">{filteredInvoices.length}</span>
            <p className="text-sm text-muted-foreground">
              {filteredInvoices.length === 1 ? "invoice" : "invoices"} in selected period
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleExport} disabled={filteredInvoices.length === 0}>
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
