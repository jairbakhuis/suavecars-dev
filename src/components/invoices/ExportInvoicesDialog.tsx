import { useState, useMemo } from "react";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { CalendarIcon, Download, Copy, Check, AlertTriangle } from "lucide-react";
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
import { Separator } from "@/components/ui/separator";
import { Invoice, useUpdateInvoice } from "@/hooks/use-invoices";
import { EXPORT_FORMATS } from "@/lib/export";
import {
  detectModifiedInvoices,
  formatModifiedInvoicesText,
  generateExportHash,
  ModifiedInvoiceInfo,
} from "@/lib/export/export-hash";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSettings } from "@/hooks/use-settings";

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
  const { getSetting } = useSettings();
  const ratesIncludeTax = getSetting("rates_include_tax") === "true";

  const [startDate, setStartDate] = useState<Date>(startOfMonth(new Date()));
  const [endDate, setEndDate] = useState<Date>(endOfMonth(new Date()));
  const [formatId, setFormatId] = useState(EXPORT_FORMATS[0].id);
  const [showWarning, setShowWarning] = useState(false);
  const [modifiedInvoices, setModifiedInvoices] = useState<ModifiedInvoiceInfo[]>([]);
  const [copied, setCopied] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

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

    // Check for modified invoices (only for Zoho format)
    if (formatId === "zoho") {
      const modified = detectModifiedInvoices(filteredInvoices);
      if (modified.length > 0) {
        setModifiedInvoices(modified);
        setShowWarning(true);
        return;
      }
    }

    // No modified invoices — export all
    proceedWithExport(filteredInvoices);
  };

  const proceedWithExport = async (invoicesToExport: Invoice[]) => {
    setIsExporting(true);
    try {
      selectedFormat.exportFn(invoicesToExport, currencyCode, ratesIncludeTax);

      // Update last_exported_at and export_hash for exported invoices
      const now = new Date().toISOString();
      const updates = invoicesToExport.map((inv) => ({
        id: inv.id,
        hash: generateExportHash(inv),
      }));

      // Batch update via individual calls (no raw SQL)
      for (const { id, hash } of updates) {
        await supabase
          .from("invoices")
          .update({ last_exported_at: now, export_hash: hash })
          .eq("id", id);
      }

      toast.success(`Exported ${invoicesToExport.length} invoices as CSV`);
      setShowWarning(false);
      setModifiedInvoices([]);
      onOpenChange(false);
    } catch (error) {
      toast.error("Failed to update export tracking");
    } finally {
      setIsExporting(false);
    }
  };

  const handleProceedWithClean = () => {
    const modifiedIds = new Set(modifiedInvoices.map((m) => m.invoice.id));
    const cleanInvoices = filteredInvoices.filter((inv) => !modifiedIds.has(inv.id));

    if (cleanInvoices.length === 0) {
      toast.error("No clean invoices to export — all invoices in this period have been modified since last export");
      return;
    }

    proceedWithExport(cleanInvoices);
  };

  const handleCopyText = async () => {
    const text = formatModifiedInvoicesText(modifiedInvoices);
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCancel = () => {
    setShowWarning(false);
    setModifiedInvoices([]);
    setCopied(false);
  };

  const handleClose = (value: boolean) => {
    if (!value) {
      setShowWarning(false);
      setModifiedInvoices([]);
      setCopied(false);
    }
    onOpenChange(value);
  };

  // Warning view — show modified invoices
  if (showWarning && modifiedInvoices.length > 0) {
    const modifiedIds = new Set(modifiedInvoices.map((m) => m.invoice.id));
    const cleanCount = filteredInvoices.filter((inv) => !modifiedIds.has(inv.id)).length;
    const copyText = formatModifiedInvoicesText(modifiedInvoices);

    return (
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="max-w-lg max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
              Some invoices have been updated since last export
            </DialogTitle>
            <DialogDescription>
              The following {modifiedInvoices.length} invoice{modifiedInvoices.length > 1 ? "s have" : " has"} been
              modified since {modifiedInvoices.length > 1 ? "they were" : "it was"} last exported.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-auto space-y-3">
            {/* Copy button */}
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopyText}
              className="w-full"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 mr-2 text-green-600" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 mr-2" />
                  Copy to Clipboard
                </>
              )}
            </Button>

            {/* Modified invoices list */}
            <div className="rounded-lg border bg-muted/50 p-3 space-y-2 text-sm font-mono max-h-[200px] overflow-auto">
              {copyText.split("\n").map((line, i) => (
                <div key={i} className={cn("text-foreground", line.startsWith("---") && "text-muted-foreground")}>
                  {line || "\u00A0"}
                </div>
              ))}
            </div>

            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
              These invoices have been removed from the export file. Update them manually in Zoho
              Books using the details above.
            </div>

            {cleanCount > 0 && (
              <p className="text-sm text-muted-foreground text-center">
                {cleanCount} clean invoice{cleanCount !== 1 ? "s" : ""} will be included in the export.
              </p>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={handleCancel}>
              Cancel
            </Button>
            <Button onClick={handleProceedWithClean} disabled={isExporting || cleanCount === 0}>
              <Download className="mr-2 h-4 w-4" />
              {isExporting ? "Exporting..." : `Proceed with Export (${cleanCount})`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  // Normal export view
  return (
    <Dialog open={open} onOpenChange={handleClose}>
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
          <Button variant="outline" onClick={() => handleClose(false)}>
            Cancel
          </Button>
          <Button onClick={handleExport} disabled={filteredInvoices.length === 0 || isExporting}>
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
