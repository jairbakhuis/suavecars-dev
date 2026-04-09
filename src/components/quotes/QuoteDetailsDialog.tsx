import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Quote, useUpdateQuote } from "@/hooks/use-quotes";
import { useCurrency } from "@/hooks/use-currency";
import { format, parseISO, isPast } from "date-fns";
import { CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";

interface QuoteDetailsDialogProps {
  quote: Quote | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function getQuoteStatusVariant(status: string): any {
  const map: Record<string, string> = {
    draft: "completed",
    sent: "confirmed",
    accepted: "available",
    declined: "cancelled",
    expired: "pending",
  };
  return map[status] || "pending";
}

export function QuoteDetailsDialog({ quote, open, onOpenChange }: QuoteDetailsDialogProps) {
  const { format: formatCurrency } = useCurrency();
  const updateQuote = useUpdateQuote();

  if (!quote) return null;

  const effectiveStatus = (quote.status === "draft" || quote.status === "sent") && quote.valid_until && isPast(parseISO(quote.valid_until))
    ? "expired" : quote.status;

  const handleStatusChange = async (newStatus: string) => {
    try {
      const updates: any = { id: quote.id, status: newStatus };
      if (newStatus === "accepted") updates.accepted_at = new Date().toISOString();
      if (newStatus === "declined") updates.declined_at = new Date().toISOString();
      await updateQuote.mutateAsync(updates);
      toast.success(`Quote marked as ${newStatus}`);
    } catch {
      toast.error("Failed to update quote");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {quote.quote_number}
            <StatusBadge variant={getQuoteStatusVariant(effectiveStatus)}>
              {effectiveStatus.charAt(0).toUpperCase() + effectiveStatus.slice(1)}
            </StatusBadge>
          </DialogTitle>
        </DialogHeader>

        <Card>
          <CardContent className="pt-4 space-y-2 text-sm">
            {quote.clients && (
              <div><span className="text-muted-foreground">Client:</span> {quote.clients.first_name} {quote.clients.last_name}</div>
            )}
            {!quote.clients && quote.prospect_name && (
              <div><span className="text-muted-foreground">Prospect:</span> {quote.prospect_name} {quote.prospect_email && `(${quote.prospect_email})`}</div>
            )}
            {quote.vehicles && (
              <div>
                <span className="text-muted-foreground">Vehicle:</span>{" "}
                {quote.vehicles.car_models ? `${quote.vehicles.car_models.brand} ${quote.vehicles.car_models.model}` : ""} ({quote.vehicles.license_plate})
              </div>
            )}
            {quote.rental_start_date && quote.rental_end_date && (
              <div>
                <span className="text-muted-foreground">Rental:</span>{" "}
                {format(new Date(quote.rental_start_date), "MMM d, yyyy HH:mm")} – {format(new Date(quote.rental_end_date), "MMM d, yyyy HH:mm")}
                {quote.rental_days && ` (${quote.rental_days} days)`}
              </div>
            )}
            {quote.daily_rate && (
              <div><span className="text-muted-foreground">Daily Rate:</span> {formatCurrency(quote.daily_rate)}</div>
            )}
            {quote.valid_until && (
              <div>
                <span className="text-muted-foreground">Valid Until:</span>{" "}
                <span className={isPast(parseISO(quote.valid_until)) ? "text-destructive font-medium" : ""}>
                  {format(parseISO(quote.valid_until), "MMM d, yyyy")}
                </span>
              </div>
            )}

            {Array.isArray(quote.extras) && quote.extras.length > 0 && (
              <div>
                <span className="text-muted-foreground">Extras:</span>
                <ul className="ml-4 mt-1 list-disc">
                  {quote.extras.map((e: any, i: number) => (
                    <li key={i}>{e.name} × {e.quantity} — {formatCurrency(e.total_price)}</li>
                  ))}
                </ul>
              </div>
            )}

            {(quote.discount_amount ?? 0) > 0 && (
              <div><span className="text-muted-foreground">Discount:</span> -{formatCurrency(quote.discount_amount!)}</div>
            )}
            {quote.tax_amount != null && (
              <div><span className="text-muted-foreground">Tax:</span> {formatCurrency(quote.tax_amount)}</div>
            )}
            {quote.total_amount != null && (
              <div className="pt-2 border-t font-semibold text-base">Total: {formatCurrency(quote.total_amount)}</div>
            )}

            {quote.notes && (
              <div className="pt-2 border-t">
                <span className="text-muted-foreground">Notes:</span>
                <p className="mt-1 whitespace-pre-wrap">{quote.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {(effectiveStatus === "sent") && (
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => handleStatusChange("declined")} disabled={updateQuote.isPending}>
              <XCircle className="mr-1 h-4 w-4" /> Mark Declined
            </Button>
            <Button onClick={() => handleStatusChange("accepted")} disabled={updateQuote.isPending}>
              <CheckCircle2 className="mr-1 h-4 w-4" /> Mark Accepted
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
