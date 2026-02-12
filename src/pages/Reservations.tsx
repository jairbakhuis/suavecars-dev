import { useState, useCallback, useMemo } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { TableFilters, FilterConfig } from "@/components/ui/table-filters";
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
import { useVehicles, Vehicle } from "@/hooks/use-vehicles";
import { useCarModels } from "@/hooks/use-car-models";
import { VehiclePickupReturn, InspectionType } from "@/components/reservations/VehiclePickupReturn";
import { ReservationWizard } from "@/components/reservations/ReservationWizard";
import { ReservationDetailsDialog } from "@/components/reservations/ReservationDetailsDialog";
import { Plus, Trash2, Edit, PlayCircle, StopCircle, CheckCircle2, Car, CalendarClock, CalendarCheck, CircleCheckBig } from "lucide-react";
import { format, startOfWeek, endOfWeek } from "date-fns";
import { toast } from "sonner";
import { StatCard } from "@/components/ui/stat-card";

// Filter configuration for reservations
const reservationFilters: FilterConfig[] = [
  {
    id: "search",
    label: "Search",
    type: "search",
    placeholder: "Search reservations, clients, vehicles...",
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
    label: "Status",
    type: "select",
    options: [
      { label: "Pending", value: "pending" },
      { label: "Confirmed", value: "confirmed" },
      { label: "Active", value: "active" },
    ],
  },
  {
    id: "start_date",
    label: "Pickup Date",
    type: "daterange",
    placeholder: "Filter by pickup",
  },
];

const Reservations = () => {
  const { data: reservations = [], isLoading } = useReservations();
  const { data: vehicles = [] } = useVehicles();
  const { data: carModels = [] } = useCarModels();
  const updateReservation = useUpdateReservation();
  const deleteReservation = useDeleteReservation();

  const [wizardOpen, setWizardOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingReservation, setEditingReservation] = useState<Reservation | null>(null);
  const [editForm, setEditForm] = useState({
    status: "pending" as ReservationStatus,
    notes: "",
  });
  const [showCompleted, setShowCompleted] = useState(false);
  const [filteredActiveReservations, setFilteredActiveReservations] = useState<Reservation[]>([]);

  // Details dialog state
  const [detailsReservation, setDetailsReservation] = useState<Reservation | null>(null);

  // Pickup/Return state
  const [inspectionReservation, setInspectionReservation] = useState<Reservation | null>(null);
  const [inspectionType, setInspectionType] = useState<InspectionType>("pickup");

  // Split reservations into active and completed
  const activeReservations = reservations.filter(
    (r) => r.status !== "completed" && r.status !== "cancelled"
  );
  const completedReservations = reservations.filter(
    (r) => r.status === "completed" || r.status === "cancelled"
  );

  // Stats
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

  // Callback for filtered data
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

    try {
      await updateReservation.mutateAsync({
        id: editingReservation.id,
        status: editForm.status,
        notes: editForm.notes || null,
      });
      toast.success("Reservation updated");
      setEditDialogOpen(false);
      setEditingReservation(null);
    } catch (error) {
      toast.error("Failed to update reservation");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this reservation?")) return;
    try {
      await deleteReservation.mutateAsync(id);
      toast.success("Reservation deleted");
    } catch (error) {
      toast.error("Failed to delete reservation");
    }
  };

  const columns = [
    {
      header: "Reservation #",
      accessorKey: "reservation_number" as const,
      className: "font-medium",
      sortable: true,
    },
    {
      header: "Client",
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
      header: "Vehicle",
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
      header: "Pickup",
      cell: (row: Reservation) =>
        format(new Date(row.start_date), "MMM d, yyyy"),
      sortable: true,
      sortFn: (a: Reservation, b: Reservation) => 
        new Date(a.start_date).getTime() - new Date(b.start_date).getTime(),
    },
    {
      header: "Return",
      cell: (row: Reservation) =>
        format(new Date(row.end_date), "MMM d, yyyy"),
      sortable: true,
      sortFn: (a: Reservation, b: Reservation) => 
        new Date(a.end_date).getTime() - new Date(b.end_date).getTime(),
    },
    {
      header: "Total",
      accessorKey: "total_amount" as const,
      cell: (row: Reservation) =>
        `$${row.total_amount.toLocaleString()}`,
      sortable: true,
    },
    {
      header: "Status",
      accessorKey: "status" as const,
      cell: (row: Reservation) => (
        <StatusBadge variant={row.status}>{row.status}</StatusBadge>
      ),
      sortable: true,
    },
    {
      header: "Actions",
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
                title="Start Rental (Pickup)"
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
                title="End Rental (Return)"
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
      <PageHeader title="Reservations" description="Manage bookings and rental schedules">
        <Button onClick={() => setWizardOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          New Reservation
        </Button>
      </PageHeader>

      {/* Stats Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Active Rentals" value={stats.active} icon={Car} />
        <StatCard title="Upcoming This Week" value={stats.upcoming} icon={CalendarClock} />
        <StatCard title="Confirmed" value={stats.confirmed} icon={CalendarCheck} />
        <StatCard title="Completed" value={stats.completed} icon={CircleCheckBig} />
      </div>

      {/* Active Reservations */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold">Active Reservations</h2>
        
        {/* Filters */}
        <TableFilters
          filters={reservationFilters}
          data={activeReservations}
          onFilteredDataChange={handleFilteredDataChange}
        />

        <DataTable
          columns={columns}
          data={filteredActiveReservations}
          emptyMessage="No active reservations match your filters."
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
              Completed & Cancelled ({completedReservations.length})
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="show-completed" className="text-sm text-muted-foreground">
              Show completed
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
            emptyMessage="No completed or cancelled reservations yet."
            isLoading={isLoading}
            onRowClick={(row) => setDetailsReservation(row)}
          />
        )}
      </div>

      {/* Reservation Details Dialog */}
      <ReservationDetailsDialog
        reservation={detailsReservation}
        open={!!detailsReservation}
        onOpenChange={(open) => {
          if (!open) setDetailsReservation(null);
        }}
      />

      {/* New Reservation Wizard */}
      <ReservationWizard open={wizardOpen} onOpenChange={setWizardOpen} />

      {/* Edit Reservation Dialog (simple status/notes update) */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Reservation</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            {editingReservation && (
              <div className="text-sm text-muted-foreground">
                <p>
                  <strong>Reservation:</strong> {editingReservation.reservation_number}
                </p>
                <p>
                  <strong>Client:</strong>{" "}
                  {editingReservation.clients
                    ? `${editingReservation.clients.first_name} ${editingReservation.clients.last_name}`
                    : "Unknown"}
                </p>
              </div>
            )}

            <div className="space-y-2">
              <Label>Status</Label>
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
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="confirmed">Confirmed</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Notes</Label>
              <Textarea
                value={editForm.notes}
                onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
              />
            </div>

            <Button
              onClick={handleUpdateReservation}
              disabled={updateReservation.isPending}
            >
              {updateReservation.isPending ? "Updating..." : "Update Reservation"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Vehicle Pickup/Return Dialog */}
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
