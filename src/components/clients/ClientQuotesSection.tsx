import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { useQuotes, Quote } from "@/hooks/use-quotes";
import { useCurrency } from "@/hooks/use-currency";
import { QuoteWizardDialog } from "@/components/quotes/QuoteWizardDialog";
import { QuoteDetailsDialog } from "@/components/quotes/QuoteDetailsDialog";
import { format, isPast, parseISO } from "date-fns";
import { FileText, Plus } from "lucide-react";

interface ClientQuotesSectionProps {
  clientId: string;
  clientName: string;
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

export function ClientQuotesSection({ clientId, clientName }: ClientQuotesSectionProps) {
  const { data: allQuotes = [], isLoading } = useQuotes();
  const { format: formatCurrency } = useCurrency();
  const [wizardOpen, setWizardOpen] = useState(false);
  const [detailsQuote, setDetailsQuote] = useState<Quote | null>(null);

  const clientQuotes = allQuotes
    .filter(q => q.client_id === clientId)
    .map(q => {
      if ((q.status === "draft" || q.status === "sent") && q.valid_until && isPast(parseISO(q.valid_until))) {
        return { ...q, status: "expired" };
      }
      return q;
    });

  const columns = [
    {
      header: "Quote #",
      accessorKey: "quote_number" as const,
      className: "font-medium",
    },
    {
      header: "Dates",
      cell: (row: Quote) => {
        if (!row.rental_start_date || !row.rental_end_date) return "—";
        return `${format(new Date(row.rental_start_date), "MMM d")} – ${format(new Date(row.rental_end_date), "MMM d, yyyy")}`;
      },
    },
    {
      header: "Total",
      cell: (row: Quote) => row.total_amount ? formatCurrency(row.total_amount) : "—",
    },
    {
      header: "Status",
      cell: (row: Quote) => (
        <StatusBadge variant={getQuoteStatusVariant(row.status)}>
          {row.status.charAt(0).toUpperCase() + row.status.slice(1)}
        </StatusBadge>
      ),
    },
    {
      header: "Valid Until",
      cell: (row: Quote) => {
        if (!row.valid_until) return "—";
        const isExpired = isPast(parseISO(row.valid_until));
        return (
          <span className={isExpired ? "text-destructive font-medium" : ""}>
            {format(parseISO(row.valid_until), "MMM d, yyyy")}
          </span>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-sm font-medium text-muted-foreground">
          Quotes for {clientName}
        </h3>
        <Button size="sm" variant="outline" onClick={() => setWizardOpen(true)}>
          <Plus className="mr-1 h-4 w-4" /> New Quote
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={clientQuotes}
        emptyMessage="No quotes for this client"
        isLoading={isLoading}
        onRowClick={row => setDetailsQuote(row)}
      />

      <QuoteWizardDialog
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        defaultClientId={clientId}
      />

      <QuoteDetailsDialog
        quote={detailsQuote}
        open={!!detailsQuote}
        onOpenChange={open => { if (!open) setDetailsQuote(null); }}
      />
    </div>
  );
}
