import { useState, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useTenant } from "@/contexts/TenantContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { TableFilters, FilterConfig } from "@/components/ui/table-filters";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useReservations,
  useUpdateReservation,
  useDeleteReservation,
  ReservationStatus,
  Reservation,
} from "@/hooks/use-reservations";
import { useRiskScores, useDismissRiskFlag } from "@/hooks/use-risk-score";
import { RiskBadge } from "@/components/reservations/RiskBadge";
import { useAuth } from "@/hooks/use-auth";
import { useVehicles, Vehicle } from "@/hooks/use-vehicles";
import { useCarModels } from "@/hooks/use-car-models";
import { VehiclePickupReturn, InspectionType } from "@/components/reservations/VehiclePickupReturn";
import { ReservationWizard } from "@/components/reservations/ReservationWizard";
import { ReservationDetailsDialog } from "@/components/reservations/ReservationDetailsDialog";
import { FleetCalendarView } from "@/components/reservations/FleetCalendarView";
import { QuoteWizardDialog } from "@/components/quotes/QuoteWizardDialog";
import { QuotesListTab } from "@/components/quotes/QuotesListTab";
import { Quote } from "@/hooks/use-quotes";
import { Plus, Trash2, Edit, PlayCircle, StopCircle, CheckCircle2, Car, CalendarClock, CalendarCheck, CircleCheckBig, List, CalendarDays, FileText } from "lucide-react";
import { format, startOfWeek, endOfWeek } from "date-fns";
import { toast } from "sonner";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { X as XIcon } from "lucide-react";

const Reservations = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const dismissNewBadge = async (reservationId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await supabase.from("reservations").update({ viewed_at: new Date().toISOString() } as any).eq("id", reservationId);
    queryClient.invalidateQueries({ queryKey: ["reservations"] });
  };

  const reservationFilters: FilterConfig[] = [
    {
      id: "search",
      label: t("common.search"),
      type: "search",
      placeholder: t("reservations.title") + "...",
      searchFields: [
        "reservation_number",
        "clients.first_name",
        "clients.last_name",
        "clients.email",
        "clients.phone",
        "vehicles.license_plate",
        "vehicles.car_models.brand",
        "vehicles.car_models.model",
      ],
    },
    {
      id: "status",
      label: t("common.status"),
      type: "select",
      options: [
        { label: t("reservations.status.pending"), value: "pending" },
        { label: t("reservations.status.confirmed"), value: "confirmed" },
        { label: t("reservations.status.active"), value: "active" },
      ],
    },
    {
      id: "start_date",
      label: t("reservations.pickupDate"),
      type: "daterange",
      placeholder: t("reservations.pickup"),
    },
  ];

  const { data: reservations = [], isLoading } = useReservations();
  const { data: vehicles = [] } = useVehicles();
  const { data: carModels = [] } = useCarModels();
  const updateReservation = useUpdateReservation();
  const deleteReservation = useDeleteReservation();
  const riskScores = useRiskScores(reservations);
  const dismissRisk = useDismissRiskFlag();
  const { user, isSuperAdmin } = useAuth();
  const { subscriptionStatus } = useTenant();

  const [wizardOpen, setWizardOpen] = useState(false);
  const [quoteWizardOpen, setQuoteWizardOpen] = useState(false);
  const [editingQuote, setEditingQuote] = useState<Quote | null>(null);
  const [convertingQuote, setConvertingQuote] = useState<Quote | null>(null);
  const [activeTab, setActiveTab] = useState("reservations");
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingReservation, setEditingReservation] = useState<Reservation | null>(null);
  const [editForm, setEditForm] = useState({
    status: "pending" as ReservationStatus,
    notes: "",
  });
  const [showCompleted, setShowCompleted] = useState(false);
  const [filteredActiveReservations, setFilteredActiveReservations] = useState<Reservation[]>([]);

  const [detailsReservation, setDetailsReservation] = useState<Reservation | null>(null);

  const [inspectionReservation, setInspectionReservation] = useState<Reservation | null>(null);
  const [inspectionType, setInspectionType] = useState<InspectionType>("pickup");

  const activeReservations = reservations.filter(
    (r) => r.status !== "completed" && r.status !== "cancelled"
  );
  const completedReservations = reservations.filter(
    (r) => r.status === "completed" || r.status === "cancelled"
  );

  const stats = useMemo(() => {
    const now = new Date();
    const weekStart = startOfWeek(now, { weekStartsOn: 0 });
    const weekEnd = endOfWeek(now, { weekStartsOn: 0 });

    const active = reservations.filter((r) => r.status === "active").length;
    const upcoming = reservations.filter((r) => {
      const start = new Date(r.start_date);
      return (r.status === "pending" || r.status === "confirmed") && start >= weekStart && start <= weekEnd;
    }).length;
    const confirmed = reservations.filter((r) => r.status === "confirmed").length;
    const completed = reservations.filter((r) => r.status === "completed").length;

    return { active, upcoming, confirmed, completed };
  }, [reservations]);

  const handleFilteredDataChange = useCallback((data: Reservation[]) => {
    setFilteredActiveReservations(data);
  }, []);

  const openEdit = (reservation: Reservation) => {
    setEditingReservation(reservation);
    setEditForm({
      status: reservation.status,
      notes: reservation.notes || "",
    });
    setEditDialogOpen(true);
  };

  const handleUpdateReservation = async () => {
    if (!editingReservation) return;

    const previousStatus = editingReservation.status;
    const newStatus = editForm.status;

    try {
      await updateReservation.mutateAsync({
        id: editingReservation.id,
        status: newStatus,
        notes: editForm.notes || null,
      });
      toast.success(t("messages.updateSuccess"));
      setEditDialogOpen(false);
      setEditingReservation(null);

      // Auto-send confirmation email when status changes to confirmed
      if (previousStatus !== "confirmed" && newStatus === "confirmed") {
        try {
          await supabase.functions.invoke("send-reservation-email", {
            body: { reservationId: editingReservation.id },
          });
          toast.success(t("reservations.confirmationEmailSent"));
        } catch (emailError) {
          console.error("Failed to send confirmation email:", emailError);
        }
      }
    } catch (error) {
      toast.error(t("messages.updateFailed"));
    }
  };

  const handleDelete = async (id: string) => {
    // Fetch related records to show in the warning
    const [
      { data: relatedContracts },
      { data: relatedInvoices },
      { data: relatedDamageReports },
      { data: relatedExtras },
      { data: relatedInspections },
    ] = await Promise.all([
      supabase.from("contracts").select("id, contract_number").eq("reservation_id", id),
      supabase.from("invoices").select("id, invoice_number").eq("reservation_id", id),
      supabase.from("damage_reports").select("id").eq("reservation_id", id),
      supabase.from("reservation_extras").select("id").eq("reservation_id", id),
      supabase.from("vehicle_inspections").select("id").eq("reservation_id", id),
    ]);

    const warnings: string[] = [];
    if (relatedContracts?.length) warnings.push(`${relatedContracts.length} contract(s): ${relatedContracts.map(c => c.contract_number).join(", ")}`);
    if (relatedInvoices?.length) warnings.push(`${relatedInvoices.length} invoice(s): ${relatedInvoices.map(i => i.invoice_number).join(", ")}`);
    if (relatedDamageReports?.length) warnings.push(`${relatedDamageReports.length} damage report(s)`);
    if (relatedExtras?.length) warnings.push(`${relatedExtras.length} extra(s)`);
    if (relatedInspections?.length) warnings.push(`${relatedInspections.length} vehicle inspection(s)`);

    const warningMessage = warnings.length > 0
      ? `${t("messages.confirmDelete")}\n\n⚠️ The following related records will also be permanently deleted:\n\n• ${warnings.join("\n• ")}`
      : t("messages.confirmDelete");

    if (!confirm(warningMessage)) return;

    try {
      await deleteReservation.mutateAsync(id);
      toast.success(t("messages.deleteSuccess"));
    } catch (error) {
      toast.error(t("messages.deleteFailed"));
    }
  };

  const columns = [
    {
      header: t("reservations.reservationNumber"),
      accessorKey: "reservation_number" as const,
      className: "font-medium",
      sortable: true,
      cell: (row: Reservation) => (
        <span className="flex items-center gap-2 font-medium">
          {row.reservation_number}
          {row.source === "website" && (
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 leading-none border-blue-500 text-blue-600">
              WEBSITE
            </Badge>
          )}
          {!row.viewed_at && (
            <Badge variant="default" className="text-[10px] px-1.5 py-0 h-4 leading-none gap-1 bg-green-500 hover:bg-green-600 text-white">
              NEW
              <button
                onClick={(e) => dismissNewBadge(row.id, e)}
                className="ml-0.5 hover:bg-white/20 rounded-full p-0"
                aria-label="Dismiss new badge"
              >
                <XIcon className="h-2.5 w-2.5" />
              </button>
            </Badge>
          )}
        </span>
      ),
    },
    {
      header: t("reservations.client"),
      cell: (row: Reservation) =>
        row.clients
          ? `${row.clients.first_name} ${row.clients.last_name}`
          : "Unknown",
      sortable: true,
      sortFn: (a: Reservation, b: Reservation) => {
        const aName = a.clients ? `${a.clients.first_name} ${a.clients.last_name}` : "";
        const bName = b.clients ? `${b.clients.first_name} ${b.clients.last_name}` : "";
        return aName.localeCompare(bName);
      },
    },
    {
      header: t("reservations.vehicle"),
      cell: (row: Reservation) =>
        row.vehicles?.car_models
          ? `${row.vehicles.car_models.brand} ${row.vehicles.car_models.model} (${row.vehicles.license_plate})`
          : "Unknown",
      sortable: true,
      sortFn: (a: Reservation, b: Reservation) => {
        const aVehicle = a.vehicles?.car_models ? `${a.vehicles.car_models.brand} ${a.vehicles.car_models.model}` : "";
        const bVehicle = b.vehicles?.car_models ? `${b.vehicles.car_models.brand} ${b.vehicles.car_models.model}` : "";
        return aVehicle.localeCompare(bVehicle);
      },
    },
    {
      header: t("reservations.pickup"),
      cell: (row: Reservation) =>
        format(new Date(row.start_date), "MMM d, yyyy"),
      sortable: true,
      sortFn: (a: Reservation, b: Reservation) => 
        new Date(a.start_date).getTime() - new Date(b.start_date).getTime(),
    },
    {
      header: t("reservations.return"),
      cell: (row: Reservation) =>
        format(new Date(row.end_date), "MMM d, yyyy"),
      sortable: true,
      sortFn: (a: Reservation, b: Reservation) => 
        new Date(a.end_date).getTime() - new Date(b.end_date).getTime(),
    },
    {
      header: t("common.total"),
      accessorKey: "total_amount" as const,
      cell: (row: Reservation) =>
        `$${row.total_amount.toLocaleString()}`,
      sortable: true,
    },
    {
      header: t("common.status"),
      accessorKey: "status" as const,
      cell: (row: Reservation) => {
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
      },
      sortable: true,
    },
    {
      header: t("common.actions"),
      cell: (row: Reservation) => {
        const vehicle = vehicles.find((v) => v.id === row.vehicle_id);
        const canCheckOut = row.status === "confirmed" && vehicle;
        const canCheckIn = row.status === "active" && vehicle;
        
        return (
          <div className="flex gap-1">
            {canCheckOut && (
              <Button
                variant="ghost"
                size="icon"
                title={t("reservations.processPickup")}
                onClick={(e) => {
                  e.stopPropagation();
                  setInspectionReservation(row);
                  setInspectionType("pickup");
                }}
              >
                <PlayCircle className="h-4 w-4 text-green-500" />
              </Button>
            )}
            {canCheckIn && (
              <Button
                variant="ghost"
                size="icon"
                title={t("reservations.processReturn")}
                onClick={(e) => {
                  e.stopPropagation();
                  setInspectionReservation(row);
                  setInspectionType("return");
                }}
              >
                <StopCircle className="h-4 w-4 text-orange-500" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => {
                e.stopPropagation();
                openEdit(row);
              }}
            >
              <Edit className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => {
                e.stopPropagation();
                handleDelete(row.id);
              }}
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <AppLayout>
      <PageHeader title={t("reservations.title")} description={t("reservations.description")}>
        <div className="flex gap-2">
          <Button 
            variant="outline"
            onClick={() => setQuoteWizardOpen(true)}
            disabled={!isSuperAdmin && subscriptionStatus === "suspended"}
          >
            <FileText className="mr-2 h-4 w-4" />
            New Quote
          </Button>
          <Button 
            onClick={() => setWizardOpen(true)}
            disabled={!isSuperAdmin && subscriptionStatus === "suspended"}
            title={!isSuperAdmin && subscriptionStatus === "suspended" ? "Your account has been suspended. Please contact support to restore access." : undefined}
          >
            <Plus className="mr-2 h-4 w-4" />
            {t("reservations.newReservation")}
          </Button>
        </div>
      </PageHeader>

      {/* Stats Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title={t("dashboard.activeRentals")} value={stats.active} icon={Car} />
        <StatCard title={t("dashboard.upcomingReservations")} value={stats.upcoming} icon={CalendarClock} />
        <StatCard title={t("reservations.status.confirmed")} value={stats.confirmed} icon={CalendarCheck} />
        <StatCard title={t("reservations.status.completed")} value={stats.completed} icon={CircleCheckBig} />
      </div>

      {/* Main view toggle: Reservations vs Quotes */}
      <div className="flex gap-2 mb-4">
        <Button
          variant={activeTab === "reservations" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveTab("reservations")}
        >
          Reservations
        </Button>
        <Button
          variant={activeTab === "quotes" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveTab("quotes")}
        >
          <FileText className="mr-1 h-4 w-4" />
          Quotes
        </Button>
      </div>

      {activeTab === "quotes" ? (
        <QuotesListTab
          onConvert={(quote) => {
            setConvertingQuote(quote);
            setWizardOpen(true);
            toast.info("Quote data has been pre-filled. Review and save to create the reservation.");
          }}
          onEdit={(quote) => {
            setEditingQuote(quote);
            setQuoteWizardOpen(true);
          }}
        />
      ) : (
      <>
      <Tabs defaultValue="list" className="space-y-4">
        <TabsList>
          <TabsTrigger value="list" className="gap-1.5">
            <List className="h-4 w-4" />
            {t("calendar.listView")}
          </TabsTrigger>
          <TabsTrigger value="calendar" className="gap-1.5">
            <CalendarDays className="h-4 w-4" />
            {t("calendar.calendarView")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="list">
          {/* Active Reservations */}
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">{t("reservations.title")}</h2>
            
            <TableFilters
              filters={reservationFilters}
              data={activeReservations}
              onFilteredDataChange={handleFilteredDataChange}
            />

            <DataTable
              columns={columns}
              data={filteredActiveReservations}
              emptyMessage={t("reservations.noReservations")}
              isLoading={isLoading}
              onRowClick={(row) => setDetailsReservation(row)}
            />
          </div>

          {/* Completed Reservations Toggle */}
          <div className="mt-8 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-muted-foreground" />
                <h2 className="text-lg font-semibold">
                  {t("dashboard.completedReservations")} ({completedReservations.length})
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor="show-completed" className="text-sm text-muted-foreground">
                  {t("dashboard.showCompleted")}
                </Label>
                <Switch
                  id="show-completed"
                  checked={showCompleted}
                  onCheckedChange={setShowCompleted}
                />
              </div>
            </div>

            {showCompleted && (
              <DataTable
                columns={columns}
                data={completedReservations}
                emptyMessage={t("dashboard.noCompleted")}
                isLoading={isLoading}
                onRowClick={(row) => setDetailsReservation(row)}
              />
            )}
          </div>
        </TabsContent>

        <TabsContent value="calendar">
          <FleetCalendarView
            vehicles={vehicles}
            reservations={reservations}
            onReservationClick={(res) => setDetailsReservation(res)}
          />
        </TabsContent>
      </Tabs>
      </>
      )}

      <ReservationDetailsDialog
        reservation={detailsReservation}
        open={!!detailsReservation}
        onOpenChange={(open) => {
          if (!open) setDetailsReservation(null);
        }}
      />

      <ReservationWizard
        open={wizardOpen}
        onOpenChange={(o) => { setWizardOpen(o); if (!o) setConvertingQuote(null); }}
        prefillFromQuote={convertingQuote}
      />

      <QuoteWizardDialog
        open={quoteWizardOpen}
        onOpenChange={(o) => { setQuoteWizardOpen(o); if (!o) setEditingQuote(null); }}
        editingQuote={editingQuote}
      />

      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("common.edit")} {t("reservations.title")}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            {editingReservation && (
              <div className="text-sm text-muted-foreground">
                <p>
                  <strong>{t("reservations.reservationNumber")}:</strong> {editingReservation.reservation_number}
                </p>
                <p>
                  <strong>{t("reservations.client")}:</strong>{" "}
                  {editingReservation.clients
                    ? `${editingReservation.clients.first_name} ${editingReservation.clients.last_name}`
                    : "Unknown"}
                </p>
              </div>
            )}

            <div className="space-y-2">
              <Label>{t("common.status")}</Label>
              <Select
                value={editForm.status}
                onValueChange={(value) =>
                  setEditForm({ ...editForm, status: value as ReservationStatus })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">{t("reservations.status.pending")}</SelectItem>
                  <SelectItem value="confirmed">{t("reservations.status.confirmed")}</SelectItem>
                  <SelectItem value="active">{t("reservations.status.active")}</SelectItem>
                  <SelectItem value="completed">{t("reservations.status.completed")}</SelectItem>
                  <SelectItem value="cancelled">{t("reservations.status.cancelled")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>{t("common.notes")}</Label>
              <Textarea
                value={editForm.notes}
                onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
              />
            </div>

            <Button
              onClick={handleUpdateReservation}
              disabled={updateReservation.isPending}
            >
              {updateReservation.isPending ? t("common.processing") : t("common.update")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {inspectionReservation && (
        <VehiclePickupReturn
          reservation={inspectionReservation}
          vehicle={vehicles.find((v) => v.id === inspectionReservation.vehicle_id) as Vehicle}
          open={!!inspectionReservation}
          onOpenChange={(open) => {
            if (!open) setInspectionReservation(null);
          }}
          type={inspectionType}
        />
      )}
    </AppLayout>
  );
};

export default Reservations;
