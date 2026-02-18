import { useState } from "react";
import { PlatformLayout } from "@/components/platform/PlatformLayout";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { GenerateInvoiceDialog } from "@/components/platform/GenerateInvoiceDialog";
import { usePlatformInvoices, useUpdatePlatformInvoiceStatus, formatInvoiceAmount } from "@/hooks/use-platform-invoices";
import { Plus, CheckCircle } from "lucide-react";
import { format } from "date-fns";

export default function PlatformInvoices() {
  const [generateOpen, setGenerateOpen] = useState(false);
  const { data: invoices = [], isLoading } = usePlatformInvoices();
  const updateStatus = useUpdatePlatformInvoiceStatus();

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
                        {inv.payment_status === "pending" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleMarkPaid(inv.id)}
                            disabled={updateStatus.isPending}
                          >
                            <CheckCircle className="mr-1 h-3 w-3" /> Mark Paid
                          </Button>
                        )}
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
