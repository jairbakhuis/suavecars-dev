import { useState, useMemo, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  format,
  addDays,
  addMonths,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  differenceInDays,
  isToday,
  isWeekend,
  isBefore,
  isAfter,
  isSameMonth,
  max as dateMax,
  min as dateMin,
} from "date-fns";
import { nl, enUS } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ChevronLeft, ChevronRight, Calendar, Wrench } from "lucide-react";
import { Reservation } from "@/hooks/use-reservations";
import { Vehicle } from "@/hooks/use-vehicles";
import { cn } from "@/lib/utils";

interface FleetCalendarViewProps {
  vehicles: Vehicle[];
  reservations: Reservation[];
  onReservationClick?: (reservation: Reservation) => void;
  onVehicleClick?: (vehicle: Vehicle) => void;
}

type ViewMode = "week" | "month" | "half-year";

const STATUS_COLORS: Record<string, string> = {
  confirmed: "bg-blue-500",
  active: "bg-green-500",
  pending: "bg-amber-500",
  completed: "bg-gray-400",
  cancelled: "bg-gray-300",
};

const STATUS_COLORS_HOVER: Record<string, string> = {
  confirmed: "hover:bg-blue-600",
  active: "hover:bg-green-600",
  pending: "hover:bg-amber-600",
  completed: "hover:bg-gray-500",
  cancelled: "hover:bg-gray-400",
};

export function FleetCalendarView({
  vehicles,
  reservations,
  onReservationClick,
  onVehicleClick,
}: FleetCalendarViewProps) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === "nl" ? nl : enUS;
  

  const [viewMode, setViewMode] = useState<ViewMode>("week");
  const [currentDate, setCurrentDate] = useState(new Date());

  const { startDate, endDate, days } = useMemo(() => {
    let start: Date;
    let end: Date;
    if (viewMode === "week") {
      start = startOfWeek(currentDate, { weekStartsOn: 1 });
      end = endOfWeek(currentDate, { weekStartsOn: 1 });
    } else if (viewMode === "half-year") {
      start = startOfMonth(currentDate);
      end = endOfMonth(addMonths(currentDate, 5));
    } else {
      start = startOfMonth(currentDate);
      end = endOfMonth(currentDate);
    }
    const dayCount = differenceInDays(end, start) + 1;
    const dayList: Date[] = [];
    for (let i = 0; i < dayCount; i++) {
      dayList.push(addDays(start, i));
    }
    return { startDate: start, endDate: end, days: dayList };
  }, [currentDate, viewMode]);

  const maintenanceVehicleIds = useMemo(
    () => new Set(vehicles.filter((v) => v.status === "maintenance").map((v) => v.id)),
    [vehicles]
  );

  const navigate = (direction: number) => {
    if (viewMode === "week") {
      setCurrentDate((d) => addDays(d, direction * 7));
    } else if (viewMode === "half-year") {
      setCurrentDate((d) => addMonths(d, direction * 6));
    } else {
      setCurrentDate((d) => addMonths(d, direction));
    }
  };

  const goToToday = () => setCurrentDate(new Date());

  const getVehicleReservations = (vehicleId: string) => {
    return reservations.filter((r) => {
      if (r.vehicle_id !== vehicleId) return false;
      if (r.status === "cancelled") return false;
      const rStart = new Date(r.start_date);
      const rEnd = new Date(r.end_date);
      return !isAfter(rStart, endDate) && !isBefore(rEnd, startDate);
    });
  };

  const getBarStyle = (reservation: Reservation, colWidth: number) => {
    const rStart = new Date(reservation.start_date);
    const rEnd = new Date(reservation.end_date);
    const visibleStart = dateMax([rStart, startDate]);
    const visibleEnd = dateMin([rEnd, endDate]);
    const startOffset = differenceInDays(visibleStart, startDate);
    const duration = differenceInDays(visibleEnd, visibleStart) + 1;
    const left = startOffset * colWidth;
    const width = duration * colWidth;
    return { left: `${left}px`, width: `${width}px` };
  };

  const MIN_COL_WIDTH = viewMode === "week" ? 120 : viewMode === "half-year" ? 20 : 44;

  // Measure container to stretch columns
  const [containerWidth, setContainerWidth] = useState(0);
  const measureRef = useRef<HTMLDivElement>(null);

  const COL_WIDTH = useMemo(() => {
    if (containerWidth <= 0) return MIN_COL_WIDTH;
    const naturalWidth = containerWidth / days.length;
    return Math.max(MIN_COL_WIDTH, naturalWidth);
  }, [containerWidth, days.length, MIN_COL_WIDTH]);

  // Observe container size
  useEffect(() => {
    const el = measureRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <TooltipProvider delayDuration={200}>
      <div className="rounded-lg border bg-card overflow-hidden">
        {/* Toolbar */}
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => navigate(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={goToToday}>
              {t("calendar.today")}
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <span className="text-sm font-medium ml-2">
              {format(startDate, "d MMM", { locale })} – {format(endDate, "d MMM yyyy", { locale })}
            </span>
          </div>
          <div className="flex items-center gap-1 rounded-md border p-0.5">
            <Button
              variant={viewMode === "week" ? "default" : "ghost"}
              size="sm"
              className="h-7 px-3 text-xs"
              onClick={() => setViewMode("week")}
            >
              {t("calendar.week")}
            </Button>
            <Button
              variant={viewMode === "month" ? "default" : "ghost"}
              size="sm"
              className="h-7 px-3 text-xs"
              onClick={() => setViewMode("month")}
            >
              {t("calendar.month")}
            </Button>
            <Button
              variant={viewMode === "half-year" ? "default" : "ghost"}
              size="sm"
              className="h-7 px-3 text-xs"
              onClick={() => setViewMode("half-year")}
            >
              {t("calendar.halfYear")}
            </Button>
          </div>
        </div>

        {vehicles.length === 0 ? (
          <div className="flex h-48 items-center justify-center text-muted-foreground">
            <Calendar className="mr-2 h-5 w-5" />
            {t("calendar.noVehicles")}
          </div>
        ) : (
          <div className="flex overflow-hidden">
            {/* Frozen left columns */}
            <div className="flex-shrink-0 border-r bg-card z-10">
              {/* Header spacer */}
              <div className="h-10 border-b bg-muted/50 flex items-center px-3 gap-4">
                <span className="text-xs font-medium text-muted-foreground w-24">{t("fleet.licensePlate")}</span>
                <span className="text-xs font-medium text-muted-foreground w-32">{t("fleet.model")}</span>
              </div>
              {/* Vehicle rows */}
              {vehicles.map((vehicle) => (
                <div
                  key={vehicle.id}
                  className="h-12 border-b flex items-center px-3 gap-4 cursor-pointer hover:bg-muted/30 transition-colors"
                  onClick={() => onVehicleClick?.(vehicle)}
                >
                  <span className="text-xs font-mono font-medium w-24 truncate">
                    {vehicle.license_plate}
                  </span>
                  <span className="text-xs text-muted-foreground w-32 truncate">
                    {vehicle.car_models
                      ? `${vehicle.car_models.brand} ${vehicle.car_models.model}`
                      : "—"}
                  </span>
                </div>
              ))}
            </div>

            {/* Scrollable date grid */}
            <div ref={measureRef} className="flex-1 overflow-x-auto">
              <div style={{ minWidth: days.length * COL_WIDTH }}>
                {/* Month separator headers for half-year view */}
                {viewMode === "half-year" && (
                  <div className="h-6 border-b bg-muted/70 flex">
                    {(() => {
                      const monthGroups: { label: string; span: number }[] = [];
                      let currentMonth = "";
                      days.forEach((day) => {
                        const label = format(day, "MMM yyyy", { locale });
                        if (label !== currentMonth) {
                          monthGroups.push({ label, span: 1 });
                          currentMonth = label;
                        } else {
                          monthGroups[monthGroups.length - 1].span++;
                        }
                      });
                      return monthGroups.map((g) => (
                        <div
                          key={g.label}
                          className="flex-shrink-0 flex items-center justify-center border-r text-[10px] font-semibold text-muted-foreground"
                          style={{ width: g.span * COL_WIDTH }}
                        >
                          {g.label}
                        </div>
                      ));
                    })()}
                  </div>
                )}
                {/* Date headers */}
                <div className={cn("border-b bg-muted/50 flex", viewMode === "half-year" ? "h-6" : "h-10")}>
                  {days.map((day) => (
                    <div
                      key={day.toISOString()}
                      className={cn(
                        "flex-shrink-0 flex flex-col items-center justify-center border-r text-xs",
                        isToday(day) && "bg-primary/10 font-bold text-primary",
                        isWeekend(day) && !isToday(day) && "bg-muted/80",
                        viewMode === "half-year" && day.getDate() === 1 && "border-l-2 border-l-muted-foreground/30"
                      )}
                      style={{ width: COL_WIDTH }}
                    >
                      {viewMode === "half-year" ? (
                        <span className="leading-none text-[9px]">
                          {day.getDate()}
                        </span>
                      ) : (
                        <>
                          <span className="leading-none">
                            {format(day, viewMode === "week" ? "EEE" : "E", { locale })}
                          </span>
                          <span className="leading-none mt-0.5 text-[10px]">
                            {format(day, "d", { locale })}
                          </span>
                        </>
                      )}
                    </div>
                  ))}
                </div>

                {/* Vehicle rows with reservation bars */}
                {vehicles.map((vehicle) => {
                  const vehicleReservations = getVehicleReservations(vehicle.id);
                  const isMaintenance = maintenanceVehicleIds.has(vehicle.id);

                  return (
                    <div key={vehicle.id} className="h-12 border-b relative flex">
                      {/* Grid cells for background */}
                      {days.map((day) => (
                        <div
                          key={day.toISOString()}
                          className={cn(
                            "flex-shrink-0 border-r h-full",
                            isToday(day) && "bg-primary/5",
                            isWeekend(day) && !isToday(day) && "bg-muted/40",
                            viewMode === "half-year" && day.getDate() === 1 && "border-l-2 border-l-muted-foreground/30"
                          )}
                          style={{ width: COL_WIDTH }}
                        />
                      ))}

                      {/* Today indicator line */}
                      {days.some((d) => isToday(d)) && (
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-primary z-20 pointer-events-none"
                          style={{
                            left: `${differenceInDays(new Date(), startDate) * COL_WIDTH}px`,
                          }}
                        />
                      )}

                      {/* Maintenance bar */}
                      {isMaintenance && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div
                              className="absolute top-1.5 bottom-1.5 left-0 right-0 rounded-sm flex items-center justify-center gap-1 cursor-pointer z-10"
                              style={{
                                background:
                                  "repeating-linear-gradient(45deg, hsl(0 72% 51% / 0.15), hsl(0 72% 51% / 0.15) 6px, hsl(0 72% 51% / 0.25) 6px, hsl(0 72% 51% / 0.25) 12px)",
                                border: "1px solid hsl(0 72% 51% / 0.3)",
                              }}
                              onClick={() => onVehicleClick?.(vehicle)}
                            >
                              <Wrench className="h-3.5 w-3.5 text-destructive" />
                              <span className="text-[10px] font-medium text-destructive">
                                {t("calendar.maintenance")}
                              </span>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p className="font-medium">{vehicle.license_plate} — {t("calendar.maintenance")}</p>
                            <p className="text-xs text-muted-foreground">{t("calendar.blocked")}</p>
                          </TooltipContent>
                        </Tooltip>
                      )}

                      {/* Reservation bars */}
                      {!isMaintenance &&
                        vehicleReservations.map((res) => {
                          const barStyle = getBarStyle(res, COL_WIDTH);
                          const clientName = res.clients
                            ? `${res.clients.first_name} ${res.clients.last_name}`
                            : "—";
                          return (
                            <Tooltip key={res.id}>
                              <TooltipTrigger asChild>
                                <div
                                  className={cn(
                                    "absolute top-1.5 bottom-1.5 rounded-sm flex items-center px-2 cursor-pointer z-10 transition-colors text-white shadow-sm",
                                    STATUS_COLORS[res.status] || "bg-blue-500",
                                    STATUS_COLORS_HOVER[res.status] || "hover:bg-blue-600"
                                  )}
                                  style={barStyle}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onReservationClick?.(res);
                                  }}
                                >
                                  <span className="text-[10px] font-medium truncate leading-none">
                                    {clientName}
                                  </span>
                                </div>
                              </TooltipTrigger>
                              <TooltipContent side="top">
                                <div className="space-y-1">
                                  <p className="font-medium">{clientName}</p>
                                  <p className="text-xs">
                                    {format(new Date(res.start_date), "d MMM", { locale })} –{" "}
                                    {format(new Date(res.end_date), "d MMM", { locale })}
                                  </p>
                                  <p className="text-xs capitalize">{t(`reservations.status.${res.status}`)}</p>
                                </div>
                              </TooltipContent>
                            </Tooltip>
                          );
                        })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Legend */}
        <div className="border-t px-4 py-2 flex flex-wrap gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm bg-blue-500" />
            <span>{t("reservations.status.confirmed")}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm bg-green-500" />
            <span>{t("reservations.status.active")}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm bg-amber-500" />
            <span>{t("reservations.status.pending")}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm bg-gray-400" />
            <span>{t("reservations.status.completed")}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div
              className="w-3 h-3 rounded-sm"
              style={{
                background:
                  "repeating-linear-gradient(45deg, hsl(0 72% 51% / 0.15), hsl(0 72% 51% / 0.15) 3px, hsl(0 72% 51% / 0.3) 3px, hsl(0 72% 51% / 0.3) 6px)",
                border: "1px solid hsl(0 72% 51% / 0.3)",
              }}
            />
            <span>{t("calendar.maintenance")}</span>
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}
