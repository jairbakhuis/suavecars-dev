import { useState, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ReservationDetailsDialog } from "@/components/reservations/ReservationDetailsDialog";
import { Reservation as FullReservation } from "@/hooks/use-reservations";
import { useVehicles, Vehicle } from "@/hooks/use-vehicles";
import { VehiclePickupReturn, InspectionType } from "@/components/reservations/VehiclePickupReturn";
import { useRiskScores, useDismissRiskFlag } from "@/hooks/use-risk-score";
import { RiskBadge } from "@/components/reservations/RiskBadge";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { TableFilters, FilterConfig } from "@/components/ui/table-filters";
import { Calendar as CalendarIcon, Clock, CheckCircle, ArrowUp, ArrowDown, PlayCircle, StopCircle, X as XIcon } from "lucide-react";
import { format, isToday, isFuture, parseISO, startOfDay, addDays, addMonths, isBefore } from "date-fns";

interface Reservation {
  id: string;
  reservation_number: string;
  start_date: string;
  end_date: string;
  status: "pending" | "confirmed" | "active" | "completed" | "cancelled";
  vehicle_id?: string;
  client_id?: string;
  viewed_at?: string | null;
  clients?: {
    first_name: string;
    last_name: string;
  };
  vehicles?: {
    license_plate: string;
    car_models?: {
      brand: string;
      model: string;
    };
  };
}

interface DashboardReservationsProps {
  reservations: Reservation[];
  isLoading?: boolean;
}

export function DashboardReservations({
  reservations,
  isLoading,
}: DashboardReservationsProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data: vehicles = [] } = useVehicles();
  const { user } = useAuth();
  const riskScores = useRiskScores(reservations as unknown as FullReservation[]);
  const dismissRisk = useDismissRiskFlag();
  const [showCompleted, setShowCompleted] = useState(false);
  const [upcomingFilter, setUpcomingFilter] = useState<string>("all");
  const [selectedReservation, setSelectedReservation] = useState<FullReservation | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [inspectionReservation, setInspectionReservation] = useState<Reservation | null>(null);
  const [inspectionType, setInspectionType] = useState<InspectionType>("pickup");
  const [filteredToday, setFilteredToday] = useState<Reservation[]>([]);
  const [filteredUpcoming, setFilteredUpcoming] = useState<Reservation[]>([]);
  const [filteredCompleted, setFilteredCompleted] = useState<Reservation[]>([]);

  const dismissNewBadge = async (reservationId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await supabase.from("reservations").update({ viewed_at: new Date().toISOString() } as any).eq("id", reservationId);
    queryClient.invalidateQueries({ queryKey: ["reservations"] });
  };

  const today = startOfDay(new Date());

  const todaysActivity = useMemo(() => reservations.filter((r) => {
    if (r.status === "cancelled" || r.status === "completed") return false;
    const startDate = startOfDay(parseISO(r.start_date));
    const endDate = startOfDay(parseISO(r.end_date));
    return isToday(startDate) || isToday(endDate);
  }), [reservations]);

  const upcomingReservations = useMemo(() => {
    const filtered = reservations.filter((r) => {
      if (r.status === "cancelled" || r.status === "completed") return false;
      const startDate = startOfDay(parseISO(r.start_date));
      const endDate = startOfDay(parseISO(r.end_date));
      if (isToday(startDate) || isToday(endDate)) return false;
      const isUpcoming = isFuture(startDate) || r.status === "active" || r.status === "confirmed" || r.status === "pending";
      if (!isUpcoming) return false;
      if (upcomingFilter === "week") return isBefore(startDate, addDays(today, 7));
      if (upcomingFilter === "month") return isBefore(startDate, addMonths(today, 1));
      return true;
    });
    // Sort: high risk first, then by date
    return filtered.sort((a, b) => {
      const riskA = riskScores.get(a.id);
      const riskB = riskScores.get(b.id);
      const riskOrder = { high: 0, medium: 1, low: 2 };
      const aOrder = (riskA && !riskA.dismissed) ? riskOrder[riskA.level] : 3;
      const bOrder = (riskB && !riskB.dismissed) ? riskOrder[riskB.level] : 3;
      if (aOrder !== bOrder) return aOrder - bOrder;
      return parseISO(a.start_date).getTime() - parseISO(b.start_date).getTime();
    });
  }, [reservations, upcomingFilter, today, riskScores]);

  const completedReservations = useMemo(() => reservations.filter(
    (r) => r.status === "completed"
  ), [reservations]);

  const onFilteredTodayChange = useCallback((data: Reservation[]) => setFilteredToday(data), []);
  const onFilteredUpcomingChange = useCallback((data: Reservation[]) => setFilteredUpcoming(data), []);
  const onFilteredCompletedChange = useCallback((data: Reservation[]) => setFilteredCompleted(data), []);

  const searchFilterConfig: FilterConfig[] = useMemo(() => [
    {
      id: "search",
      label: t("common.search", "Search"),
      type: "search" as const,
      placeholder: t("dashboard.searchReservations", "Search by name, number, vehicle..."),
      searchFields: ["reservation_number", "clients.first_name", "clients.last_name", "vehicles.license_plate", "vehicles.car_models.brand", "vehicles.car_models.model"],
    },
    {
      id: "status",
      label: t("common.status"),
      type: "select" as const,
      options: [
        { label: t("reservations.status.pending"), value: "pending" },
        { label: t("reservations.status.confirmed"), value: "confirmed" },
        { label: t("reservations.status.active"), value: "active" },
      ],
    },
  ], [t]);

  const basicSearchFilter: FilterConfig[] = useMemo(() => [
    {
      id: "search",
      label: t("common.search", "Search"),
      type: "search" as const,
      placeholder: t("dashboard.searchReservations", "Search by name, number, vehicle..."),
      searchFields: ["reservation_number", "clients.first_name", "clients.last_name", "vehicles.license_plate", "vehicles.car_models.brand", "vehicles.car_models.model"],
    },
  ], [t]);

  const getActivityType = (reservation: Reservation): "pickup" | "return" => {
    const startDate = startOfDay(parseISO(reservation.start_date));
    if (isToday(startDate)) return "pickup";
    return "return";
  };

  const clientSortFn = (a: Reservation, b: Reservation) => {
    const aName = a.clients ? `${a.clients.first_name} ${a.clients.last_name}` : "";
    const bName = b.clients ? `${b.clients.first_name} ${b.clients.last_name}` : "";
    return aName.localeCompare(bName);
  };
  const vehicleSortFn = (a: Reservation, b: Reservation) => {
    const aV = a.vehicles?.car_models ? `${a.vehicles.car_models.brand} ${a.vehicles.car_models.model}` : "";
    const bV = b.vehicles?.car_models ? `${b.vehicles.car_models.brand} ${b.vehicles.car_models.model}` : "";
    return aV.localeCompare(bV);
  };
  const dateSortFn = (a: Reservation, b: Reservation) => parseISO(a.start_date).getTime() - parseISO(b.start_date).getTime();
  const statusSortFn = (a: Reservation, b: Reservation) => a.status.localeCompare(b.status);

  const handleStartProcess = useCallback((reservation: Reservation, type: InspectionType) => {
    setInspectionReservation(reservation);
    setInspectionType(type);
  }, []);

  const todaysColumns = [
    {
      header: t("common.status"),
      sortable: true,
      sortFn: (a: Reservation, b: Reservation) => {
        const aType = getActivityType(a);
        const bType = getActivityType(b);
        return aType.localeCompare(bType);
      },
      cell: (row: Reservation) => {
        const activityType = getActivityType(row);
        return (
          <Badge
            variant={activityType === "pickup" ? "default" : "secondary"}
            className="flex items-center gap-1 w-fit"
          >
            {activityType === "pickup" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
            {activityType === "pickup" ? t("reservations.pickup") : t("reservations.return")}
          </Badge>
        );
      },
    },
    { header: t("reservations.reservationNumber"), accessorKey: "reservation_number" as const, sortable: true, cell: (row: Reservation) => (
      <span className="flex items-center gap-2">
        {row.reservation_number}
        {!row.viewed_at && (
          <Badge variant="default" className="text-[10px] px-1.5 py-0 h-4 leading-none gap-1 bg-green-500 hover:bg-green-600 text-white">
            NEW
            <button onClick={(e) => dismissNewBadge(row.id, e)} className="ml-0.5 hover:bg-white/20 rounded-full p-0" aria-label="Dismiss">
              <XIcon className="h-2.5 w-2.5" />
            </button>
          </Badge>
        )}
      </span>
    ) },
    { header: t("reservations.client"), sortable: true, sortFn: clientSortFn, cell: (row: Reservation) => row.clients ? `${row.clients.first_name} ${row.clients.last_name}` : "-" },
    { header: t("reservations.vehicle"), sortable: true, sortFn: vehicleSortFn, cell: (row: Reservation) => row.vehicles?.car_models ? `${row.vehicles.car_models.brand} ${row.vehicles.car_models.model} (${row.vehicles.license_plate})` : "-" },
    { header: t("common.status"), sortable: true, sortFn: statusSortFn, cell: (row: Reservation) => {
      const risk = riskScores.get(row.id);
      return (
        <div className="flex items-center gap-2">
          <StatusBadge variant={row.status}>{t(`reservations.status.${row.status}`)}</StatusBadge>
          {risk && !risk.dismissed && (
            <RiskBadge
              level={risk.level}
              reasons={risk.reasons}
              reservationId={row.id}
              onDismiss={() => user && dismissRisk.mutate({
                reservationId: row.id,
                riskLevel: risk.level,
                reasons: risk.reasons,
                userId: user.id,
              })}
            />
          )}
        </div>
      );
    }},
    {
      header: t("common.actions", "Actions"),
      cell: (row: Reservation) => {
        const canPickup = row.status === "confirmed" || row.status === "pending";
        const canReturn = row.status === "active";
        if (!canPickup && !canReturn) return null;
        return (
          <Button
            size="sm"
            variant="ghost"
            className="flex items-center gap-1"
            onClick={(e) => {
              e.stopPropagation();
              handleStartProcess(row, canPickup ? "pickup" : "return");
            }}
          >
            {canPickup ? (
              <PlayCircle className="h-4 w-4 text-green-500" />
            ) : (
              <StopCircle className="h-4 w-4 text-orange-500" />
            )}
            {canPickup ? t("reservations.pickup") : t("reservations.return")}
          </Button>
        );
      },
    },
  ];

  const upcomingColumns = [
    { header: t("reservations.reservationNumber"), accessorKey: "reservation_number" as const, sortable: true, cell: (row: Reservation) => (
      <span className="flex items-center gap-2">
        {row.reservation_number}
        {!row.viewed_at && (
          <Badge variant="default" className="text-[10px] px-1.5 py-0 h-4 leading-none gap-1 bg-green-500 hover:bg-green-600 text-white">
            NEW
            <button onClick={(e) => dismissNewBadge(row.id, e)} className="ml-0.5 hover:bg-white/20 rounded-full p-0" aria-label="Dismiss">
              <XIcon className="h-2.5 w-2.5" />
            </button>
          </Badge>
        )}
      </span>
    ) },
    { header: t("reservations.client"), sortable: true, sortFn: clientSortFn, cell: (row: Reservation) => row.clients ? `${row.clients.first_name} ${row.clients.last_name}` : "-" },
    { header: t("reservations.vehicle"), sortable: true, sortFn: vehicleSortFn, cell: (row: Reservation) => row.vehicles?.car_models ? `${row.vehicles.car_models.brand} ${row.vehicles.car_models.model}` : "-" },
    { header: t("common.date"), sortable: true, sortFn: dateSortFn, cell: (row: Reservation) => `${format(parseISO(row.start_date), "MMM d")} - ${format(parseISO(row.end_date), "MMM d, yyyy")}` },
    { header: t("common.status"), sortable: true, sortFn: statusSortFn, cell: (row: Reservation) => {
      const risk = riskScores.get(row.id);
      return (
        <div className="flex items-center gap-2">
          <StatusBadge variant={row.status}>{t(`reservations.status.${row.status}`)}</StatusBadge>
          {risk && !risk.dismissed && (
            <RiskBadge
              level={risk.level}
              reasons={risk.reasons}
              reservationId={row.id}
              onDismiss={() => user && dismissRisk.mutate({
                reservationId: row.id,
                riskLevel: risk.level,
                reasons: risk.reasons,
                userId: user.id,
              })}
            />
          )}
        </div>
      );
    }},
  ];

  const completedColumns = [
    { header: t("reservations.reservationNumber"), accessorKey: "reservation_number" as const, sortable: true },
    { header: t("reservations.client"), sortable: true, sortFn: clientSortFn, cell: (row: Reservation) => row.clients ? `${row.clients.first_name} ${row.clients.last_name}` : "-" },
    { header: t("reservations.vehicle"), sortable: true, sortFn: vehicleSortFn, cell: (row: Reservation) => row.vehicles?.car_models ? `${row.vehicles.car_models.brand} ${row.vehicles.car_models.model}` : "-" },
    { header: t("common.date"), sortable: true, sortFn: dateSortFn, cell: (row: Reservation) => `${format(parseISO(row.start_date), "MMM d")} - ${format(parseISO(row.end_date), "MMM d, yyyy")}` },
    { header: t("common.status"), cell: () => <StatusBadge variant="completed">{t("reservations.status.completed")}</StatusBadge> },
  ];

  const handleRowClick = (row: Reservation) => {
    setSelectedReservation(row as unknown as FullReservation);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-6" role="region" aria-label={t("dashboard.reservationsOverview", "Reservations overview")}>
      {/* Today's Activity */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Clock className="h-5 w-5" />
            {t("dashboard.todaysActivity")}
            {todaysActivity.length > 0 && <Badge variant="secondary">{todaysActivity.length}</Badge>}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {todaysActivity.length > 0 && (
            <TableFilters filters={basicSearchFilter} data={todaysActivity} onFilteredDataChange={onFilteredTodayChange} />
          )}
          <DataTable
            columns={todaysColumns}
            data={todaysActivity.length > 0 ? filteredToday : todaysActivity}
            onRowClick={handleRowClick}
            emptyMessage={t("dashboard.noActivityToday")}
            isLoading={isLoading}
            aria-label={t("dashboard.todaysActivity")}
          />
        </CardContent>
      </Card>

      {/* Upcoming Reservations */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <CardTitle className="flex items-center gap-2 text-lg">
              <CalendarIcon className="h-5 w-5" />
              {t("dashboard.upcomingReservations")}
              {upcomingReservations.length > 0 && <Badge variant="secondary">{upcomingReservations.length}</Badge>}
            </CardTitle>
            <ToggleGroup type="single" value={upcomingFilter} onValueChange={(val) => val && setUpcomingFilter(val)} size="sm">
              <ToggleGroupItem value="week" className="text-xs px-3">{t("dashboard.thisWeek", "This Week")}</ToggleGroupItem>
              <ToggleGroupItem value="month" className="text-xs px-3">{t("dashboard.thisMonth", "This Month")}</ToggleGroupItem>
              <ToggleGroupItem value="all" className="text-xs px-3">{t("dashboard.allUpcoming", "All")}</ToggleGroupItem>
            </ToggleGroup>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {upcomingReservations.length > 0 && (
            <TableFilters filters={searchFilterConfig} data={upcomingReservations} onFilteredDataChange={onFilteredUpcomingChange} />
          )}
          <DataTable
            columns={upcomingColumns}
            data={upcomingReservations.length > 0 ? filteredUpcoming : upcomingReservations}
            onRowClick={handleRowClick}
            emptyMessage={t("dashboard.noUpcoming")}
            isLoading={isLoading}
            aria-label={t("dashboard.upcomingReservations")}
          />
        </CardContent>
      </Card>

      {/* Completed Reservations Toggle */}
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Switch id="show-completed" checked={showCompleted} onCheckedChange={setShowCompleted} />
          <Label htmlFor="show-completed" className="flex items-center gap-2">
            <CheckCircle className="h-4 w-4" />
            {t("dashboard.showCompleted")}
            {completedReservations.length > 0 && <Badge variant="outline">{completedReservations.length}</Badge>}
          </Label>
        </div>

        {showCompleted && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <CheckCircle className="h-5 w-5" />
                {t("dashboard.completedReservations")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {completedReservations.length > 0 && (
                <TableFilters filters={basicSearchFilter} data={completedReservations} onFilteredDataChange={onFilteredCompletedChange} />
              )}
              <DataTable
                columns={completedColumns}
                data={completedReservations.length > 0 ? filteredCompleted : completedReservations}
                onRowClick={handleRowClick}
                emptyMessage={t("dashboard.noCompleted")}
                isLoading={isLoading}
              />
            </CardContent>
          </Card>
        )}
      </div>

      <ReservationDetailsDialog reservation={selectedReservation} open={dialogOpen} onOpenChange={setDialogOpen} />

      {inspectionReservation && (
        <VehiclePickupReturn
          reservation={inspectionReservation as unknown as FullReservation}
          vehicle={vehicles.find((v) => v.id === inspectionReservation.vehicle_id) as Vehicle}
          open={!!inspectionReservation}
          onOpenChange={(open) => {
            if (!open) setInspectionReservation(null);
          }}
          type={inspectionType}
        />
      )}
    </div>
  );
}
