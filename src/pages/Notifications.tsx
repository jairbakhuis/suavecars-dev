import { useState, useMemo, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TableFilters, FilterConfig } from "@/components/ui/table-filters";
import { Bell, Check, CheckCheck, X, CreditCard, AlertTriangle, Calendar, CheckCircle, RefreshCw } from "lucide-react";
import {
  useNotifications,
  useMarkNotificationRead,
  useMarkAllNotificationsRead,
  useDismissNotification,
  useUnreadNotificationCount,
  type Notification,
} from "@/hooks/use-notifications";
import { useAdminBasePath } from "@/hooks/use-base-path";
import { useSyncInvoiceToZoho } from "@/hooks/use-zoho-sync";
import { useNavigate } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { cn } from "@/lib/utils";

const typeIcons: Record<string, React.ElementType> = {
  new_reservation: Calendar,
  quote_accepted: CheckCircle,
  payment_received: CreditCard,
  zoho_sync_failed: AlertTriangle,
};

const typeColors: Record<string, string> = {
  new_reservation: "text-green-500",
  quote_accepted: "text-yellow-500",
  payment_received: "text-emerald-500",
  zoho_sync_failed: "text-destructive",
};

const typeLabels: Record<string, string> = {
  new_reservation: "New Reservation",
  quote_accepted: "Quote Accepted",
  payment_received: "Payment Received",
  zoho_sync_failed: "Zoho Sync Failed",
};

const Notifications = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const basePath = useAdminBasePath();
  const { data: notifications = [], isLoading } = useNotifications();
  const unreadCount = useUnreadNotificationCount();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const dismiss = useDismissNotification();
  const syncInvoice = useSyncInvoiceToZoho();
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [filteredData, setFilteredData] = useState<Notification[]>([]);

  const displayData = useMemo(() => {
    let data = notifications;
    if (typeFilter !== "all") {
      data = data.filter((n) => n.type === typeFilter);
    }
    return data;
  }, [notifications, typeFilter]);

  const onFilteredDataChange = useCallback((data: Notification[]) => setFilteredData(data), []);

  const filterConfig: FilterConfig[] = useMemo(() => [
    {
      id: "search",
      label: t("common.search", "Search"),
      type: "search" as const,
      placeholder: "Search notifications...",
      searchFields: ["title", "message"],
    },
  ], [t]);

  const handleNavigate = (notification: Notification) => {
    if (!notification.entity_id) return;
    if (!notification.read_at) markRead.mutate(notification.id);
    switch (notification.entity_type) {
      case "reservation":
        navigate(`${basePath}/reservations?open=${notification.entity_id}`);
        break;
      case "quote":
        navigate(`${basePath}/reservations?tab=quotes&open=${notification.entity_id}`);
        break;
      case "invoice":
        navigate(`${basePath}/invoices?open=${notification.entity_id}`);
        break;
    }
  };

  const columns = [
    {
      header: "Type",
      cell: (row: Notification) => {
        const Icon = typeIcons[row.type] || Bell;
        const colorClass = typeColors[row.type] || "text-muted-foreground";
        return (
          <div className={cn("flex items-center gap-2", colorClass)}>
            <Icon className="h-4 w-4" />
            <span className="text-xs font-medium">{typeLabels[row.type] || row.type}</span>
          </div>
        );
      },
      sortable: true,
      sortFn: (a: Notification, b: Notification) => a.type.localeCompare(b.type),
    },
    {
      header: "Message",
      cell: (row: Notification) => {
        const isUnread = !row.read_at;
        return (
          <div className="space-y-0.5 max-w-md">
            <p className={cn("text-sm truncate", isUnread ? "font-semibold" : "font-normal")}>
              {row.title}
            </p>
            <p className="text-xs text-muted-foreground line-clamp-1">{row.message}</p>
          </div>
        );
      },
    },
    {
      header: "Date",
      cell: (row: Notification) => (
        <span className="text-xs text-muted-foreground whitespace-nowrap">
          {format(parseISO(row.created_at), "MMM d, yyyy HH:mm")}
        </span>
      ),
      sortable: true,
      sortFn: (a: Notification, b: Notification) =>
        parseISO(b.created_at).getTime() - parseISO(a.created_at).getTime(),
    },
    {
      header: "Status",
      cell: (row: Notification) => (
        row.read_at
          ? <Badge variant="outline" className="text-[10px]">Read</Badge>
          : <Badge variant="default" className="text-[10px]">Unread</Badge>
      ),
      sortable: true,
      sortFn: (a: Notification, b: Notification) => {
        if (!a.read_at && b.read_at) return -1;
        if (a.read_at && !b.read_at) return 1;
        return 0;
      },
    },
    {
      header: "Actions",
      cell: (row: Notification) => (
        <div className="flex items-center gap-1">
          {!row.read_at && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={(e) => { e.stopPropagation(); markRead.mutate(row.id); }}
              title="Mark as read"
            >
              <Check className="h-3.5 w-3.5" />
            </Button>
          )}
          {row.type === "zoho_sync_failed" && row.entity_id && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={(e) => {
                e.stopPropagation();
                syncInvoice.mutate(row.entity_id!);
                if (!row.read_at) markRead.mutate(row.id);
              }}
              title="Retry Sync"
              disabled={syncInvoice.isPending}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", syncInvoice.isPending && "animate-spin")} />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-destructive"
            onClick={(e) => { e.stopPropagation(); dismiss.mutate(row.id); }}
            title="Dismiss"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  const typeFilterButtons = [
    { value: "all", label: "All" },
    { value: "new_reservation", label: "Reservations" },
    { value: "quote_accepted", label: "Quotes" },
    { value: "payment_received", label: "Payments" },
    { value: "zoho_sync_failed", label: "Sync Errors" },
  ];

  return (
    <AppLayout>
      <PageHeader
        title={t("notifications.title", "Notifications")}
        description={t("notifications.description", "View and manage all notifications")}
      >
        {unreadCount > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="gap-1"
            onClick={() => markAllRead.mutate()}
          >
            <CheckCheck className="h-4 w-4" />
            Mark all read ({unreadCount})
          </Button>
        )}
      </PageHeader>

      <div className="space-y-4">
        <div className="flex items-center gap-2 flex-wrap">
          {typeFilterButtons.map((btn) => (
            <Button
              key={btn.value}
              variant={typeFilter === btn.value ? "default" : "outline"}
              size="sm"
              className="text-xs"
              onClick={() => setTypeFilter(btn.value)}
            >
              {btn.label}
              {btn.value !== "all" && (
                <Badge variant="secondary" className="ml-1.5 text-[10px] px-1.5 py-0 h-4">
                  {notifications.filter((n) => n.type === btn.value).length}
                </Badge>
              )}
            </Button>
          ))}
        </div>

        <TableFilters filters={filterConfig} data={displayData} onFilteredDataChange={onFilteredDataChange} />

        <DataTable
          columns={columns}
          data={displayData.length > 0 ? filteredData : displayData}
          onRowClick={handleNavigate}
          emptyMessage={t("notifications.empty", "No notifications")}
          isLoading={isLoading}
        />
      </div>
    </AppLayout>
  );
};

export default Notifications;
