import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

export function CalendarBlockedLegend({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <div className={cn("flex items-center gap-2 text-xs text-muted-foreground", className)}>
      <span className="inline-block h-2.5 w-2.5 rounded-full bg-muted-foreground/30" />
      <span>{t("booking.calendar.noCarsAvailable", "No cars available")}</span>
    </div>
  );
}
