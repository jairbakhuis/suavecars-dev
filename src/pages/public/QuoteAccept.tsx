import { useState, useEffect, useMemo } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Loader2, CheckCircle2, XCircle, AlertTriangle, Phone, Mail } from "lucide-react";
import { useTenant } from "@/contexts/TenantContext";
import { useBasePath } from "@/hooks/use-base-path";
import { useBusinessSettings } from "@/hooks/use-settings";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";

export default function QuoteAccept() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { tenantId, tenantName } = useTenant();
  const basePath = useBasePath();
  const { data: settings = [] } = useBusinessSettings();
  const token = searchParams.get("token");

  const [quote, setQuote] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [declining, setDeclining] = useState(false);
  const [declineDialogOpen, setDeclineDialogOpen] = useState(false);
  const [declineComplete, setDeclineComplete] = useState(false);

  const companyName = settings.find(s => s.key === "business_name")?.value || tenantName || "Rental Company";
  const companyPhone = settings.find(s => s.key === "business_phone")?.value || settings.find(s => s.key === "whatsapp_number")?.value || "";
  const companyEmail = settings.find(s => s.key === "business_email")?.value || "";
  const currencyCode = settings.find(s => s.key === "currency")?.value || "EUR";
  const taxRate = parseFloat(settings.find(s => s.key === "tax_rate")?.value || "0");
  const ratesIncludeTax = settings.find(s => s.key === "rates_include_tax")?.value === "true";

  const fmt = (amount: number) => {
    try {
      return new Intl.NumberFormat("en-US", { style: "currency", currency: currencyCode, minimumFractionDigits: 2 }).format(amount);
    } catch {
      return `${currencyCode} ${amount.toFixed(2)}`;
    }
  };

  useEffect(() => {
    if (!token) {
      setError("invalid");
      setLoading(false);
      return;
    }

    const fetchQuote = async () => {
      try {
        const { data, error: qErr } = await supabase
          .from("quotes")
          .select(`
            *,
            clients(first_name, last_name, email, phone),
            vehicles(license_plate, car_models(brand, model, year))
          `)
          .eq("acceptance_token", token)
          .maybeSingle();

        if (qErr || !data) {
          setError("invalid");
          return;
        }

        // Check if tenant matches
        if (tenantId && data.tenant_id !== tenantId) {
          setError("invalid");
          return;
        }

        setQuote(data);
      } catch {
        setError("invalid");
      } finally {
        setLoading(false);
      }
    };

    fetchQuote();
  }, [token, tenantId]);

  const effectiveStatus = useMemo(() => {
    if (!quote) return null;
    if ((quote.status === "draft" || quote.status === "sent") && quote.valid_until) {
      const validDate = new Date(quote.valid_until + "T23:59:59");
      if (validDate < new Date()) return "expired";
    }
    return quote.status;
  }, [quote]);

  const vehicleName = quote?.vehicles?.car_models
    ? `${quote.vehicles.car_models.brand} ${quote.vehicles.car_models.model}${quote.vehicles.car_models.year ? ` (${quote.vehicles.car_models.year})` : ""}`
    : null;

  const clientName = quote?.clients
    ? `${quote.clients.first_name} ${quote.clients.last_name}`
    : quote?.prospect_name || "Customer";

  const handleAccept = () => {
    if (!quote) return;

    // Build checkout URL with quote data pre-filled
    const params = new URLSearchParams();
    if (quote.vehicle_id) params.set("vehicleId", quote.vehicle_id);
    if (quote.rental_start_date) {
      const start = new Date(quote.rental_start_date);
      params.set("pickup", format(start, "yyyy-MM-dd"));
      params.set("pickupTime", format(start, "HH:mm"));
    }
    if (quote.rental_end_date) {
      const end = new Date(quote.rental_end_date);
      params.set("return", format(end, "yyyy-MM-dd"));
      params.set("returnTime", format(end, "HH:mm"));
    }
    if (quote.pickup_location) params.set("locationName", quote.pickup_location);
    params.set("quote_token", token!);

    navigate(`${basePath}/checkout?${params.toString()}`);
  };

  const handleDecline = async () => {
    if (!quote || !token) return;
    setDeclining(true);
    try {
      const { error: updateErr } = await supabase
        .from("quotes")
        .update({
          status: "declined",
          declined_at: new Date().toISOString(),
        })
        .eq("acceptance_token", token);

      if (updateErr) throw updateErr;

      // Notify tenant via edge function
      try {
        await supabase.functions.invoke("send-quote-email", {
          body: {
            action: "notify_decline",
            quoteId: quote.id,
            clientName,
          },
        });
      } catch {
        // Non-blocking
      }

      setDeclineComplete(true);
      setDeclineDialogOpen(false);
    } catch {
      toast.error("Failed to decline quote. Please try again.");
    } finally {
      setDeclining(false);
    }
  };

  if (loading) {
    return (
      <PublicLayout>
        <div className="container max-w-2xl py-16">
          <Skeleton className="h-8 w-48 mx-auto mb-8" />
          <Skeleton className="h-64 w-full" />
        </div>
      </PublicLayout>
    );
  }

  // Error states
  if (error === "invalid" || !quote) {
    return (
      <PublicLayout>
        <div className="container max-w-lg py-16 text-center space-y-4">
          <AlertTriangle className="h-12 w-12 text-destructive mx-auto" />
          <h1 className="text-2xl font-bold">Invalid Quote Link</h1>
          <p className="text-muted-foreground">This quote link is invalid or has expired.</p>
        </div>
      </PublicLayout>
    );
  }

  if (declineComplete) {
    return (
      <PublicLayout>
        <div className="container max-w-lg py-16 text-center space-y-4">
          <XCircle className="h-12 w-12 text-muted-foreground mx-auto" />
          <h1 className="text-2xl font-bold">Quote Declined</h1>
          <p className="text-muted-foreground">
            Thank you for letting us know. Feel free to contact us if you change your mind.
          </p>
          {(companyPhone || companyEmail) && (
            <div className="flex flex-col items-center gap-2 pt-4">
              {companyPhone && (
                <a href={`tel:${companyPhone}`} className="flex items-center gap-2 text-primary hover:underline">
                  <Phone className="h-4 w-4" /> {companyPhone}
                </a>
              )}
              {companyEmail && (
                <a href={`mailto:${companyEmail}`} className="flex items-center gap-2 text-primary hover:underline">
                  <Mail className="h-4 w-4" /> {companyEmail}
                </a>
              )}
            </div>
          )}
        </div>
      </PublicLayout>
    );
  }

  if (effectiveStatus === "expired") {
    return (
      <PublicLayout>
        <div className="container max-w-lg py-16 text-center space-y-4">
          <AlertTriangle className="h-12 w-12 text-amber-500 mx-auto" />
          <h1 className="text-2xl font-bold">Quote Expired</h1>
          <p className="text-muted-foreground">
            This quote has expired. Please contact {companyName} for a new quote.
          </p>
          {(companyPhone || companyEmail) && (
            <div className="flex flex-col items-center gap-2 pt-4">
              {companyPhone && (
                <a href={`tel:${companyPhone}`} className="flex items-center gap-2 text-primary hover:underline">
                  <Phone className="h-4 w-4" /> {companyPhone}
                </a>
              )}
              {companyEmail && (
                <a href={`mailto:${companyEmail}`} className="flex items-center gap-2 text-primary hover:underline">
                  <Mail className="h-4 w-4" /> {companyEmail}
                </a>
              )}
            </div>
          )}
        </div>
      </PublicLayout>
    );
  }

  if (effectiveStatus === "accepted") {
    return (
      <PublicLayout>
        <div className="container max-w-lg py-16 text-center space-y-4">
          <CheckCircle2 className="h-12 w-12 text-primary mx-auto" />
          <h1 className="text-2xl font-bold">Quote Accepted</h1>
          <p className="text-muted-foreground">
            This quote has already been accepted. Your reservation is confirmed.
          </p>
        </div>
      </PublicLayout>
    );
  }

  if (effectiveStatus === "declined") {
    return (
      <PublicLayout>
        <div className="container max-w-lg py-16 text-center space-y-4">
          <XCircle className="h-12 w-12 text-muted-foreground mx-auto" />
          <h1 className="text-2xl font-bold">Quote Declined</h1>
          <p className="text-muted-foreground">
            This quote is no longer available. Please contact us for a new quote.
          </p>
          {(companyPhone || companyEmail) && (
            <div className="flex flex-col items-center gap-2 pt-4">
              {companyPhone && (
                <a href={`tel:${companyPhone}`} className="flex items-center gap-2 text-primary hover:underline">
                  <Phone className="h-4 w-4" /> {companyPhone}
                </a>
              )}
              {companyEmail && (
                <a href={`mailto:${companyEmail}`} className="flex items-center gap-2 text-primary hover:underline">
                  <Mail className="h-4 w-4" /> {companyEmail}
                </a>
              )}
            </div>
          )}
        </div>
      </PublicLayout>
    );
  }

  // Active quote — show acceptance page
  const extras = Array.isArray(quote.extras) ? quote.extras : [];

  return (
    <PublicLayout>
      <div className="container max-w-2xl py-8 space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold">Rental Quote</h1>
          <p className="text-muted-foreground">
            Quote {quote.quote_number} from {companyName}
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Quote Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Vehicle */}
            {vehicleName && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Vehicle</span>
                <span className="font-medium">{vehicleName}</span>
              </div>
            )}

            {/* Dates */}
            {quote.rental_start_date && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Pickup</span>
                <span>{format(new Date(quote.rental_start_date), "MMM d, yyyy HH:mm")}</span>
              </div>
            )}
            {quote.rental_end_date && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Return</span>
                <span>{format(new Date(quote.rental_end_date), "MMM d, yyyy HH:mm")}</span>
              </div>
            )}
            {quote.rental_days && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Duration</span>
                <span>{quote.rental_days} day{quote.rental_days > 1 ? "s" : ""}</span>
              </div>
            )}

            {/* Locations */}
            {quote.pickup_location && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Pickup Location</span>
                <span>{quote.pickup_location}</span>
              </div>
            )}
            {quote.dropoff_location && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Dropoff Location</span>
                <span>{quote.dropoff_location}</span>
              </div>
            )}

            <div className="border-t pt-4 space-y-2">
              {/* Daily rate line */}
              {quote.rental_days && quote.daily_rate && (
                <div className="flex justify-between">
                  <span>{quote.rental_days} days × {fmt(quote.daily_rate)}/day</span>
                  <span>{fmt(quote.rental_days * quote.daily_rate)}</span>
                </div>
              )}

              {/* Extras */}
              {extras.map((e: any, i: number) => (
                <div key={i} className="flex justify-between">
                  <span>{e.name}{e.quantity > 1 ? ` × ${e.quantity}` : ""}</span>
                  <span>{fmt(e.total_price || 0)}</span>
                </div>
              ))}

              {/* Discount */}
              {(quote.discount_amount ?? 0) > 0 && (
                <div className="flex justify-between text-primary">
                  <span>Discount</span>
                  <span>-{fmt(quote.discount_amount)}</span>
                </div>
              )}

              <div className="border-t pt-2 space-y-1">
                {quote.subtotal != null && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">
                      {ratesIncludeTax ? "Subtotal (incl. tax)" : "Subtotal (excl. tax)"}
                    </span>
                    <span>{fmt(quote.subtotal)}</span>
                  </div>
                )}
                {quote.tax_amount != null && taxRate > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Tax ({taxRate}%)</span>
                    <span>{fmt(quote.tax_amount)}</span>
                  </div>
                )}
                {quote.total_amount != null && (
                  <div className="flex justify-between text-lg font-bold pt-2 border-t">
                    <span>Total</span>
                    <span>{fmt(quote.total_amount)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Valid until */}
            {quote.valid_until && (
              <div className="text-sm text-muted-foreground text-center pt-2">
                This quote is valid until {format(new Date(quote.valid_until + "T00:00:00"), "MMMM d, yyyy")}
              </div>
            )}

            {/* Notes */}
            {quote.notes && (
              <div className="border-t pt-4">
                <p className="text-sm text-muted-foreground font-medium mb-1">Notes</p>
                <p className="text-sm whitespace-pre-wrap">{quote.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Action buttons */}
        <div className="flex flex-col sm:flex-row gap-3">
          <Button
            size="lg"
            className="flex-1"
            onClick={handleAccept}
            style={{
              backgroundColor: "hsl(var(--dynamic-accent, var(--primary)))",
              color: "hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))",
            }}
          >
            <CheckCircle2 className="mr-2 h-5 w-5" />
            Accept & Complete Booking
          </Button>
          <Button
            variant="outline"
            size="lg"
            onClick={() => setDeclineDialogOpen(true)}
          >
            Decline
          </Button>
        </div>

        <p className="text-xs text-center text-muted-foreground">
          This is a quotation, not an invoice. By accepting, you will be redirected to complete your booking.
        </p>
      </div>

      {/* Decline confirmation dialog */}
      <Dialog open={declineDialogOpen} onOpenChange={setDeclineDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Decline Quote</DialogTitle>
            <DialogDescription>
              Are you sure you want to decline this quote?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2">
            <Button variant="outline" onClick={() => setDeclineDialogOpen(false)} disabled={declining}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDecline} disabled={declining}>
              {declining && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Yes, Decline
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PublicLayout>
  );
}
