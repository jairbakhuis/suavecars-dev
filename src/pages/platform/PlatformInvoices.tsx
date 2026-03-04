import { useState, useEffect } from "react";
import { PlatformLayout } from "@/components/platform/PlatformLayout";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { GenerateInvoiceDialog } from "@/components/platform/GenerateInvoiceDialog";
import { usePlatformInvoices, useUpdatePlatformInvoiceStatus, useSendPlatformInvoiceEmail, useDeletePlatformInvoice, formatInvoiceAmount } from "@/hooks/use-platform-invoices";
import { Plus, CheckCircle, CreditCard, Loader2, ExternalLink, Mail, Trash2 } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useSearchParams } from "react-router-dom";

export default function PlatformInvoices() {
  const [generateOpen, setGenerateOpen] = useState(false);
  const [payingId, setPayingId] = useState<string | null>(null);
  const { data: invoices = [], isLoading } = usePlatformInvoices();
  const updateStatus = useUpdatePlatformInvoiceStatus();
  const sendEmail = useSendPlatformInvoiceEmail();
  const deleteInvoice = useDeletePlatformInvoice();
  const [searchParams, setSearchParams] = useSearchParams();

  // Handle Stripe redirect back to this page
  useEffect(() => {
    const payment = searchParams.get("payment");
    const invoiceId = searchParams.get("invoice_id");
    if (payment === "success" && invoiceId) {
      toast.success("Payment received! Marking invoice as paid…");
      updateStatus.mutate(
        { id: invoiceId, payment_status: "paid", paid_at: new Date().toISOString() },
        {
          onSettled: () => {
            // Clean up URL params
            setSearchParams({});
          },
        }
      );
    } else if (payment === "cancelled") {
      toast.info("Payment was cancelled.");
      setSearchParams({});
    }
  }, []);

  const getStatusVariant = (status: string) => {
    switch (status) {
      case "paid": return "available" as const;
      case "pending": return "reserved" as const;
      case "overdue": return "maintenance" as const;
      default: return "rented" as const;
    }
  };

  const handleMarkPaid = (id: string) => {
    updateStatus.mutate({ id, payment_status: "paid", paid_at: new Date().toISOString() });
  };

  const handleStripePayment = async (invoiceId: string) => {
    setPayingId(invoiceId);
    try {
      const { data, error } = await supabase.functions.invoke("create-platform-checkout", {
        body: { invoice_id: invoiceId },
      });

      // Handle "already paid" case — treat as success, not an error
      if (error) {
        const msg: string = (error as any)?.message || JSON.stringify(error);
        if (msg.includes("already been paid") || msg.includes("already paid")) {
          toast.success("Invoice was already paid and has been marked as paid.");
          return;
        }
        throw error;
      }

      if (!data?.url) throw new Error("No checkout URL returned");

      // Open Stripe checkout in a new tab
      window.open(data.url, "_blank");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to create payment link";
      toast.error(message);
    } finally {
      setPayingId(null);
    }
  };

  return (
    <PlatformLayout>
      <PageHeader
        title="Platform Invoices"
        description="Generate and manage tenant billing"
      >
        <Button onClick={() => setGenerateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" /> Generate Invoice
        </Button>
      </PageHeader>

      <div className="rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b text-left text-sm text-muted-foreground">
                <th className="p-4 font-medium">Invoice #</th>
                <th className="p-4 font-medium">Tenant</th>
                <th className="p-4 font-medium">Period</th>
                <th className="p-4 font-medium">Vehicles (Peak)</th>
                <th className="p-4 font-medium">Total</th>
                <th className="p-4 font-medium">Status</th>
                <th className="p-4 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">Loading...</td></tr>
              ) : invoices.length === 0 ? (
                <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">No invoices yet</td></tr>
              ) : (
                invoices.map((inv) => {
                  const currency = (inv as any).currency || (inv as any).tenants?.billing_currency || "USD";
                  const isPending = inv.payment_status === "pending" || inv.payment_status === "overdue";
                  const isProcessingPayment = payingId === inv.id;

                  return (
                    <tr key={inv.id} className="border-b last:border-0 hover:bg-muted/50">
                      <td className="p-4 text-sm font-mono">{inv.invoice_number}</td>
                      <td className="p-4 text-sm font-medium">{(inv as any).tenants?.name || "—"}</td>
                      <td className="p-4 text-sm text-muted-foreground">
                        {format(new Date(inv.billing_period_start), "MMM d")} – {format(new Date(inv.billing_period_end), "MMM d, yyyy")}
                      </td>
                      <td className="p-4 text-sm">{inv.vehicle_count}</td>
                      <td className="p-4 text-sm font-medium">{formatInvoiceAmount(inv.total_amount, currency)}</td>
                      <td className="p-4">
                        <StatusBadge variant={getStatusVariant(inv.payment_status)}>
                          {inv.payment_status}
                        </StatusBadge>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          {isPending && (
                            <>
                              {/* Stripe only for USD accounts */}
                              {currency === "USD" && (
                                <Button
                                  size="sm"
                                  variant="default"
                                  onClick={() => handleStripePayment(inv.id)}
                                  disabled={isProcessingPayment || updateStatus.isPending}
                                >
                                  {isProcessingPayment ? (
                                    <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                  ) : (
                                    <CreditCard className="mr-1 h-3 w-3" />
                                  )}
                                  Pay via Stripe
                                  <ExternalLink className="ml-1 h-3 w-3" />
                                </Button>
                              )}
                              {/* Manual mark-as-paid (always available) */}
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleMarkPaid(inv.id)}
                                disabled={updateStatus.isPending || isProcessingPayment}
                              >
                                <CheckCircle className="mr-1 h-3 w-3" /> Mark Paid
                              </Button>
                            </>
                          )}
                          {/* Send Email button always available */}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => sendEmail.mutate(inv.id)}
                            disabled={sendEmail.isPending}
                            title="Send invoice email to tenant billing address"
                          >
                            {sendEmail.isPending ? (
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                            ) : (
                              <Mail className="mr-1 h-3 w-3" />
                            )}
                            Send Email
                          </Button>
                          {inv.payment_status === "paid" && inv.paid_at && (
                            <span className="text-xs text-muted-foreground">
                              Paid {format(new Date(inv.paid_at), "MMM d, yyyy")}
                            </span>
                          )}
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive">
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Delete Invoice</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Are you sure you want to delete invoice <strong>{inv.invoice_number}</strong>? This action cannot be undone.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => deleteInvoice.mutate(inv.id)}
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                  Delete
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <GenerateInvoiceDialog open={generateOpen} onOpenChange={setGenerateOpen} />
    </PlatformLayout>
  );
}
