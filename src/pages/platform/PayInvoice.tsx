import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, AlertCircle } from "lucide-react";

export default function PayInvoice() {
  const { invoiceId } = useParams<{ invoiceId: string }>();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!invoiceId) {
      setError("Invalid payment link.");
      return;
    }

    const initCheckout = async () => {
      try {
        const { data, error: fnError } = await supabase.functions.invoke(
          "create-platform-checkout-public",
          { body: { invoice_id: invoiceId } }
        );

        if (fnError) throw fnError;
        if (!data?.url) throw new Error("No checkout URL returned.");

        window.location.href = data.url;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to initiate payment.";
        setError(msg);
      }
    };

    initCheckout();
  }, [invoiceId]);

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background p-8 text-center">
        <AlertCircle className="h-12 w-12 text-destructive" />
        <h1 className="text-xl font-semibold">Payment Error</h1>
        <p className="text-muted-foreground max-w-sm">{error}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background">
      <Loader2 className="h-10 w-10 animate-spin text-primary" />
      <p className="text-muted-foreground">Redirecting you to secure payment…</p>
    </div>
  );
}
