import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Bell, Check, CheckCheck, X, CreditCard, AlertTriangle, Calendar, CheckCircle, RefreshCw, Car } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  useNotifications,
  useUnreadNotificationCount,
  useMarkNotificationRead,
  useMarkAllNotificationsRead,
  useDismissNotification,
  type Notification,
} from "@/hooks/use-notifications";
import { useAdminBasePath } from "@/hooks/use-base-path";
import { useSyncInvoiceToZoho } from "@/hooks/use-zoho-sync";
import { formatDistanceToNow, parseISO } from "date-fns";
import { cn } from "@/lib/utils";

const typeIcons: Record<string, React.ElementType> = {
  new_reservation: Calendar,
  quote_accepted: CheckCircle,
  payment_received: CreditCard,
  zoho_sync_failed: AlertTriangle,
  vehicle_sell_recommended: Car,
};

const typeColors: Record<string, string> = {
  new_reservation: "text-green-500",
  quote_accepted: "text-yellow-500",
  payment_received: "text-emerald-500",
  zoho_sync_failed: "text-destructive",
  vehicle_sell_recommended: "text-amber-500",
};

function NotificationItem({
  notification,
  onRead,
  onDismiss,
  onNavigate,
}: {
  notification: Notification;
  onRead: (id: string) => void;
  onDismiss: (id: string) => void;
  onNavigate: (notification: Notification) => void;
}) {
  const Icon = typeIcons[notification.type] || Bell;
  const colorClass = typeColors[notification.type] || "text-muted-foreground";
  const isUnread = !notification.read_at;
  const syncInvoice = useSyncInvoiceToZoho();

  const handleClick = () => {
    if (isUnread) onRead(notification.id);
    onNavigate(notification);
  };

  const handleRetrySync = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (notification.entity_id) {
      syncInvoice.mutate(notification.entity_id);
      if (isUnread) onRead(notification.id);
    }
  };

  // Parse message into structured lines
  const messageLines = notification.message.split(" — ");
  const primaryLine = messageLines[0];
  const secondaryLine = messageLines.length > 1 ? messageLines.slice(1).join(" — ") : null;

  return (
    <div
      onClick={handleClick}
      className={cn(
        "flex gap-3 px-4 py-3 border-b border-border last:border-0 transition-colors cursor-pointer hover:bg-accent/30",
        isUnread ? "bg-accent/50" : "bg-background"
      )}
    >
      <div className={cn("mt-0.5 shrink-0", colorClass)}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0 space-y-0.5">
        <div className="flex items-center justify-between gap-2">
          <p className={cn("text-sm truncate", isUnread ? "font-semibold" : "font-medium")}>
            {notification.title}
          </p>
          <span className="text-[10px] text-muted-foreground/70 whitespace-nowrap shrink-0">
            {formatDistanceToNow(parseISO(notification.created_at), { addSuffix: true })}
          </span>
        </div>
        <p className="text-xs text-muted-foreground line-clamp-1">{primaryLine}</p>
        {secondaryLine && (
          <p className="text-xs text-muted-foreground/70 line-clamp-1">{secondaryLine}</p>
        )}
        {notification.type === "zoho_sync_failed" && notification.entity_id && (
          <Button
            variant="outline"
            size="sm"
            className="h-6 text-[10px] px-2 mt-1 gap-1"
            onClick={handleRetrySync}
            disabled={syncInvoice.isPending}
          >
            <RefreshCw className={cn("h-3 w-3", syncInvoice.isPending && "animate-spin")} />
            Retry Sync
          </Button>
        )}
      </div>
      <div className="flex flex-col gap-1 shrink-0">
        {isUnread && (
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={(e) => { e.stopPropagation(); onRead(notification.id); }}
            title="Mark as read"
          >
            <Check className="h-3 w-3" />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 text-muted-foreground hover:text-destructive"
          onClick={(e) => { e.stopPropagation(); onDismiss(notification.id); }}
          title="Dismiss"
        >
          <X className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}

export function NotificationCenter() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const basePath = useAdminBasePath();
  const [open, setOpen] = useState(false);
  const { data: allNotifications = [], isLoading } = useNotifications();
  const unreadCount = useUnreadNotificationCount();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const dismiss = useDismissNotification();

  // Show only 10 most recent in dropdown
  const notifications = allNotifications.slice(0, 10);

  const handleNavigate = (notification: Notification) => {
    setOpen(false);
    if (!notification.entity_id) return;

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
      case "vehicle":
        navigate(`${basePath}/fleet?open=${notification.entity_id}`);
        break;
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={t("notifications.title", "Notifications")}>
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[400px] p-0" sideOffset={8}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h4 className="font-semibold text-sm">{t("notifications.title", "Notifications")}</h4>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="text-xs h-7 gap-1"
              onClick={() => markAllRead.mutate()}
            >
              <CheckCheck className="h-3 w-3" />
              {t("notifications.markAllRead", "Mark all read")}
            </Button>
          )}
        </div>
        <ScrollArea className="max-h-[420px]">
          {isLoading ? (
            <div className="p-6 text-center text-sm text-muted-foreground">Loading...</div>
          ) : notifications.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">
              {t("notifications.empty", "No notifications")}
            </div>
          ) : (
            notifications.map((n) => (
              <NotificationItem
                key={n.id}
                notification={n}
                onRead={(id) => markRead.mutate(id)}
                onDismiss={(id) => dismiss.mutate(id)}
                onNavigate={handleNavigate}
              />
            ))
          )}
        </ScrollArea>
        {allNotifications.length > 0 && (
          <div className="border-t border-border px-4 py-2.5">
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-xs text-muted-foreground hover:text-foreground"
              onClick={() => { setOpen(false); navigate(`${basePath}/notifications`); }}
            >
              {t("notifications.viewAll", "View all notifications")}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
