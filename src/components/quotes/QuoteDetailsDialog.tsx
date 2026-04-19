import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Quote, useUpdateQuote, useDeleteQuote } from "@/hooks/use-quotes";
import { useCurrency } from "@/hooks/use-currency";
import { useTenant } from "@/contexts/TenantContext";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO, isPast } from "date-fns";
import { formatReservationDateTime } from "@/lib/date-time-utils";
import { CheckCircle2, XCircle, Edit, Send, Trash2, ExternalLink, AlertTriangle, RotateCcw, Download } from "lucide-react";
import { toast } from "sonner";

interface QuoteDetailsDialogProps {
  quote: Quote | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit?: (quote: Quote) => void;
  onConvert?: (quote: Quote) => void;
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

export function QuoteDetailsDialog({ quote, open, onOpenChange, onEdit, onConvert }: QuoteDetailsDialogProps) {
  const { format: formatCurrency } = useCurrency();
  const { tenantId } = useTenant();
  const updateQuote = useUpdateQuote();
  const deleteQuote = useDeleteQuote();
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [sendEmail, setSendEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const handleDownloadPdf = async () => {
    if (!quote) return;
    setDownloading(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-quote-email", {
        body: { quoteId: quote.id, action: "download" },
      });
      if (error) throw error;
      if (!data?.pdfBase64) throw new Error("No PDF returned");

      // Convert base64 to Blob and trigger download with mobile-safe fallback
      const byteChars = atob(data.pdfBase64);
      const byteNumbers = new Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) byteNumbers[i] = byteChars.charCodeAt(i);
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      const isIOS = /iPad|iPhone|iPod/.test(window.navigator.userAgent);
      const supportsDownload = "download" in HTMLAnchorElement.prototype;

      if (isIOS || !supportsDownload) {
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = data.filename || `${quote.quote_number}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }

      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success("Quote PDF downloaded");
    } catch (err: any) {
      console.error("Download quote PDF error:", err);
      toast.error("Failed to download PDF");
    } finally {
      setDownloading(false);
    }
  };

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

  const handleDelete = async () => {
    if (!confirm("Delete this quote?")) return;
    try {
      await deleteQuote.mutateAsync(quote.id);
      toast.success("Quote deleted");
      onOpenChange(false);
    } catch {
      toast.error("Failed to delete quote");
    }
  };

  const openSendDialog = () => {
    const email = quote.clients?.email || quote.prospect_email || "";
    setSendEmail(email);
    setSendDialogOpen(true);
  };

  const handleSendQuote = async () => {
    if (!sendEmail) {
      toast.error("Please enter an email address");
      return;
    }
    setSending(true);
    try {
      // Call the send-quote-email edge function
      const { error } = await supabase.functions.invoke("send-quote-email", {
        body: { quoteId: quote.id, recipientEmail: sendEmail },
      });
      if (error) throw error;

      // Update quote status
      await updateQuote.mutateAsync({
        id: quote.id,
        status: "sent",
        sent_at: new Date().toISOString(),
        sent_to_email: sendEmail,
      });

      // Log document event
      await supabase.from("document_events").insert({
        tenant_id: tenantId!,
        reservation_id: quote.id, // using quote id as reference
        document_type: "quote",
        generated_at: new Date().toISOString(),
        sent_at: new Date().toISOString(),
        sent_to_email: sendEmail,
      });

      toast.success(`Quote sent to ${sendEmail}`);
      setSendDialogOpen(false);
    } catch (err: any) {
      console.error("Send quote error:", err);
      toast.error("Failed to send quote");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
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

          {/* Status banners */}
          {effectiveStatus === "expired" && (
            <Alert variant="destructive" className="border-destructive/30 bg-destructive/5">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                This quote has expired. Update the valid until date to reactivate.
              </AlertDescription>
            </Alert>
          )}
          {effectiveStatus === "accepted" && quote.converted_reservation_id && (
            <Alert className="border-primary/30 bg-primary/5">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              <AlertDescription>
                Accepted{quote.accepted_at ? ` on ${format(new Date(quote.accepted_at), "MMM d, yyyy")}` : ""}.
                Reservation created.
              </AlertDescription>
            </Alert>
          )}

          <Card>
            <CardContent className="pt-4 space-y-2 text-sm">
              <div><span className="text-muted-foreground">Created:</span> {format(new Date(quote.created_at), "MMM d, yyyy")}</div>
              {quote.clients && (
                <div><span className="text-muted-foreground">Client:</span> {quote.clients.first_name} {quote.clients.last_name}</div>
              )}
              {!quote.clients && quote.prospect_name && (
                <div>
                  <span className="text-muted-foreground">Prospect:</span> {quote.prospect_name}
                  {quote.prospect_email && ` · ${quote.prospect_email}`}
                  {quote.prospect_phone && ` · ${quote.prospect_phone}`}
                </div>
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
                  {formatReservationDateTime(quote.rental_start_date, "MMM d, yyyy HH:mm")} – {formatReservationDateTime(quote.rental_end_date, "MMM d, yyyy HH:mm")}
                  {quote.rental_days && ` (${quote.rental_days} days)`}
                </div>
              )}
              {quote.daily_rate != null && (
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
              {quote.subtotal != null && (
                <div><span className="text-muted-foreground">Subtotal:</span> {formatCurrency(quote.subtotal)}</div>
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

          {/* Action buttons per status */}
          <div className="flex gap-2 justify-end flex-wrap">
            <Button variant="outline" onClick={handleDownloadPdf} disabled={downloading}>
              <Download className="mr-1 h-4 w-4" /> {downloading ? "Generating..." : "Download PDF"}
            </Button>
            {effectiveStatus === "draft" && (
              <>
                {onEdit && (
                  <Button variant="outline" onClick={() => { onEdit(quote); onOpenChange(false); }}>
                    <Edit className="mr-1 h-4 w-4" /> Edit
                  </Button>
                )}
                <Button variant="outline" onClick={openSendDialog}>
                  <Send className="mr-1 h-4 w-4" /> Send Quote
                </Button>
                <Button variant="destructive" size="sm" onClick={handleDelete}>
                  <Trash2 className="mr-1 h-4 w-4" /> Delete
                </Button>
              </>
            )}

            {effectiveStatus === "sent" && (
              <>
                {onEdit && (
                  <Button variant="outline" onClick={() => { onEdit(quote); onOpenChange(false); }}>
                    <Edit className="mr-1 h-4 w-4" /> Edit
                  </Button>
                )}
                <Button variant="outline" onClick={openSendDialog}>
                  <Send className="mr-1 h-4 w-4" /> Resend
                </Button>
                <Button variant="outline" onClick={() => handleStatusChange("declined")} disabled={updateQuote.isPending}>
                  <XCircle className="mr-1 h-4 w-4" /> Mark Declined
                </Button>
                <Button onClick={() => {
                  handleStatusChange("accepted");
                  if (onConvert) onConvert(quote);
                }} disabled={updateQuote.isPending}>
                  <CheckCircle2 className="mr-1 h-4 w-4" /> Mark Accepted
                </Button>
              </>
            )}

            {effectiveStatus === "accepted" && quote.converted_reservation_id && (
              <Button variant="outline" onClick={() => {
                // Navigate to reservation - for now close and show info
                toast.info(`Reservation linked: ${quote.converted_reservation_id}`);
              }}>
                <ExternalLink className="mr-1 h-4 w-4" /> View Reservation
              </Button>
            )}

            {effectiveStatus === "accepted" && !quote.converted_reservation_id && onConvert && (
              <Button onClick={() => { onConvert(quote); onOpenChange(false); }}>
                <CheckCircle2 className="mr-1 h-4 w-4" /> Convert to Reservation
              </Button>
            )}

            {effectiveStatus === "declined" && onEdit && (
              <Button onClick={() => { onEdit(quote); onOpenChange(false); }}>
                <RotateCcw className="mr-1 h-4 w-4" /> Edit & Resend
              </Button>
            )}

            {effectiveStatus === "expired" && onEdit && (
              <Button onClick={() => { onEdit(quote); onOpenChange(false); }}>
                <Edit className="mr-1 h-4 w-4" /> Edit
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Send Quote Email Dialog */}
      <Dialog open={sendDialogOpen} onOpenChange={setSendDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Send Quote</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Send quote to:</Label>
              <Input
                type="email"
                value={sendEmail}
                onChange={e => setSendEmail(e.target.value)}
                placeholder="recipient@example.com"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setSendDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleSendQuote} disabled={sending}>
                <Send className="mr-1 h-4 w-4" />
                {sending ? "Sending..." : "Send Quote"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
