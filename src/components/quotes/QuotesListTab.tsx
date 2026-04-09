import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { useQuotes, useUpdateQuote, useDeleteQuote, Quote } from "@/hooks/use-quotes";
import { useCurrency } from "@/hooks/use-currency";
import { format, isPast, parseISO } from "date-fns";
import { Edit, Trash2, Send, ArrowRightCircle, Eye } from "lucide-react";
import { toast } from "sonner";
import { QuoteDetailsDialog } from "./QuoteDetailsDialog";

interface QuotesListTabProps {
  onConvert: (quote: Quote) => void;
  onEdit: (quote: Quote) => void;
}

function getQuoteStatusVariant(status: string): any {
  const map: Record<string, string> = {
    draft: "completed",     // grey
    sent: "confirmed",      // blue
    accepted: "available",  // green
    declined: "cancelled",  // red (destructive)
    expired: "pending",     // amber
  };
  return map[status] || "pending";
}

export function QuotesListTab({ onConvert, onEdit }: QuotesListTabProps) {
  const { t } = useTranslation();
  const { data: quotes = [], isLoading } = useQuotes();
  const updateQuote = useUpdateQuote();
  const deleteQuote = useDeleteQuote();
  const { format: formatCurrency } = useCurrency();
  const [detailsQuote, setDetailsQuote] = useState<Quote | null>(null);

  const handleSend = async (quote: Quote) => {
    try {
      await updateQuote.mutateAsync({
        id: quote.id,
        status: "sent",
        sent_at: new Date().toISOString(),
      });
      toast.success("Quote marked as sent");
    } catch {
      toast.error("Failed to update quote");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this quote?")) return;
    try {
      await deleteQuote.mutateAsync(id);
      toast.success("Quote deleted");
    } catch {
      toast.error("Failed to delete quote");
    }
  };

  // Auto-expire quotes that are past valid_until
  const processedQuotes = quotes.map(q => {
    if (q.status === "draft" || q.status === "sent") {
      if (q.valid_until && isPast(parseISO(q.valid_until))) {
        return { ...q, status: "expired" };
      }
    }
    return q;
  });

  const columns = [
    {
      header: "Quote #",
      accessorKey: "quote_number" as const,
      className: "font-medium",
      sortable: true,
    },
    {
      header: t("reservations.client"),
      cell: (row: Quote) => {
        if (row.clients) return `${row.clients.first_name} ${row.clients.last_name}`;
        if (row.prospect_name) return row.prospect_name;
        return "—";
      },
      sortable: true,
      sortFn: (a: Quote, b: Quote) => {
        const aName = a.clients ? `${a.clients.first_name} ${a.clients.last_name}` : (a.prospect_name || "");
        const bName = b.clients ? `${b.clients.first_name} ${b.clients.last_name}` : (b.prospect_name || "");
        return aName.localeCompare(bName);
      },
    },
    {
      header: t("reservations.vehicle"),
      cell: (row: Quote) => {
        if (!row.vehicles) return "—";
        const model = row.vehicles.car_models;
        return model ? `${model.brand} ${model.model}` : row.vehicles.license_plate;
      },
    },
    {
      header: "Dates",
      cell: (row: Quote) => {
        if (!row.rental_start_date || !row.rental_end_date) return "—";
        return `${format(new Date(row.rental_start_date), "MMM d")} – ${format(new Date(row.rental_end_date), "MMM d, yyyy")}`;
      },
      sortable: true,
      sortFn: (a: Quote, b: Quote) => {
        const aDate = a.rental_start_date ? new Date(a.rental_start_date).getTime() : 0;
        const bDate = b.rental_start_date ? new Date(b.rental_start_date).getTime() : 0;
        return aDate - bDate;
      },
    },
    {
      header: t("common.total"),
      cell: (row: Quote) => row.total_amount ? formatCurrency(row.total_amount) : "—",
      sortable: true,
      sortFn: (a: Quote, b: Quote) => (a.total_amount || 0) - (b.total_amount || 0),
    },
    {
      header: t("common.status"),
      cell: (row: Quote) => (
        <StatusBadge variant={getQuoteStatusVariant(row.status)}>
          {row.status.charAt(0).toUpperCase() + row.status.slice(1)}
        </StatusBadge>
      ),
      sortable: true,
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
    {
      header: t("common.actions"),
      cell: (row: Quote) => (
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" title="View" onClick={e => { e.stopPropagation(); setDetailsQuote(row); }}>
            <Eye className="h-4 w-4" />
          </Button>
          {(row.status === "draft" || row.status === "sent") && (
            <Button variant="ghost" size="icon" title="Send" onClick={e => { e.stopPropagation(); handleSend(row); }}>
              <Send className="h-4 w-4" />
            </Button>
          )}
          {(row.status === "sent" || row.status === "accepted") && !row.converted_reservation_id && (
            <Button variant="ghost" size="icon" title="Convert to Reservation" onClick={e => { e.stopPropagation(); onConvert(row); }}>
              <ArrowRightCircle className="h-4 w-4 text-primary" />
            </Button>
          )}
          <Button variant="ghost" size="icon" title="Delete" onClick={e => { e.stopPropagation(); handleDelete(row.id); }}>
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        data={processedQuotes}
        emptyMessage="No quotes yet"
        isLoading={isLoading}
        onRowClick={row => setDetailsQuote(row)}
      />
      <QuoteDetailsDialog
        quote={detailsQuote}
        open={!!detailsQuote}
        onOpenChange={open => { if (!open) setDetailsQuote(null); }}
        onEdit={onEdit}
        onConvert={onConvert}
      />
    </>
  );
}
