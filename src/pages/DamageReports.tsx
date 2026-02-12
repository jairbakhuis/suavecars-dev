import { useState, useCallback } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { TableFilters, FilterConfig } from "@/components/ui/table-filters";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useDamageReports,
  useCreateDamageReport,
  useUpdateDamageReport,
  useDeleteDamageReport,
  DamageSeverity,
} from "@/hooks/use-damage-reports";
import { useVehicles } from "@/hooks/use-vehicles";
import { useReservations } from "@/hooks/use-reservations";
import { useCurrency } from "@/hooks/use-currency";
import { Plus, Trash2, Edit, AlertTriangle } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

// Filter configuration for damage reports
const damageFilters: FilterConfig[] = [
  {
    id: "search",
    label: "Search",
    type: "search",
    placeholder: "Search by vehicle, damage type...",
    searchFields: [
      "damage_type",
      "description",
      "location_on_vehicle",
      "vehicles.license_plate",
      "vehicles.car_models.brand",
      "vehicles.car_models.model",
    ],
  },
  {
    id: "severity",
    label: "Severity",
    type: "select",
    options: [
      { label: "Minor", value: "minor" },
      { label: "Moderate", value: "moderate" },
      { label: "Severe", value: "severe" },
    ],
  },
];

const DamageReports = () => {
  const { data: reports = [], isLoading } = useDamageReports();
  const { data: vehicles = [] } = useVehicles();
  const { data: reservations = [] } = useReservations();
  const { format: formatCurrency } = useCurrency();
  const createReport = useCreateDamageReport();
  const updateReport = useUpdateDamageReport();
  const deleteReport = useDeleteDamageReport();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filteredReports, setFilteredReports] = useState<typeof reports>([]);

  // Callback for filtered reports
  const handleFilteredReportsChange = useCallback((data: typeof reports) => {
    setFilteredReports(data);
  }, []);

  const [form, setForm] = useState({
    vehicle_id: "",
    reservation_id: "",
    damage_type: "",
    severity: "minor" as DamageSeverity,
    location_on_vehicle: "",
    description: "",
    repair_cost: 0,
    notes: "",
  });

  const handleSubmit = async () => {
    if (!form.vehicle_id || !form.damage_type || !form.description) {
      toast.error("Please fill in vehicle, damage type, and description");
      return;
    }

    try {
      if (editingId) {
        await updateReport.mutateAsync({
          id: editingId,
          damage_type: form.damage_type,
          severity: form.severity,
          location_on_vehicle: form.location_on_vehicle || null,
          description: form.description,
          repair_cost: form.repair_cost || null,
          notes: form.notes || null,
        });
        toast.success("Report updated");
      } else {
        await createReport.mutateAsync({
          vehicle_id: form.vehicle_id,
          reservation_id: form.reservation_id || null,
          reported_at: new Date().toISOString(),
          damage_type: form.damage_type,
          severity: form.severity,
          location_on_vehicle: form.location_on_vehicle || null,
          description: form.description,
          repair_cost: form.repair_cost || null,
          repaired_at: null,
          images: null,
          notes: form.notes || null,
          marker_x: null,
          marker_y: null,
        });
        toast.success("Report created");
      }
      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error("Failed to save report");
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({
      vehicle_id: "",
      reservation_id: "",
      damage_type: "",
      severity: "minor",
      location_on_vehicle: "",
      description: "",
      repair_cost: 0,
      notes: "",
    });
  };

  const openEdit = (report: typeof reports[0]) => {
    setEditingId(report.id);
    setForm({
      vehicle_id: report.vehicle_id,
      reservation_id: report.reservation_id || "",
      damage_type: report.damage_type,
      severity: report.severity,
      location_on_vehicle: report.location_on_vehicle || "",
      description: report.description,
      repair_cost: report.repair_cost || 0,
      notes: report.notes || "",
    });
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this damage report?")) return;
    try {
      await deleteReport.mutateAsync(id);
      toast.success("Report deleted");
    } catch (error) {
      toast.error("Failed to delete report");
    }
  };

  const columns = [
    {
      header: "Vehicle",
      cell: (row: typeof reports[0]) =>
        row.vehicles?.car_models
          ? `${row.vehicles.car_models.brand} ${row.vehicles.car_models.model} (${row.vehicles.license_plate})`
          : "-",
      sortable: true,
      sortFn: (a: typeof reports[0], b: typeof reports[0]) => {
        const aVehicle = a.vehicles?.car_models
          ? `${a.vehicles.car_models.brand} ${a.vehicles.car_models.model}`
          : "";
        const bVehicle = b.vehicles?.car_models
          ? `${b.vehicles.car_models.brand} ${b.vehicles.car_models.model}`
          : "";
        return aVehicle.localeCompare(bVehicle);
      },
    },
    {
      header: "Damage Type",
      accessorKey: "damage_type" as const,
      sortable: true,
    },
    {
      header: "Severity",
      accessorKey: "severity" as const,
      cell: (row: typeof reports[0]) => (
        <StatusBadge variant={row.severity}>{row.severity}</StatusBadge>
      ),
      sortable: true,
    },
    {
      header: "Location",
      accessorKey: "location_on_vehicle" as const,
      cell: (row: typeof reports[0]) => row.location_on_vehicle || "-",
      sortable: true,
    },
    {
      header: "Repair Cost",
      accessorKey: "repair_cost" as const,
      cell: (row: typeof reports[0]) =>
        row.repair_cost ? formatCurrency(row.repair_cost) : "-",
      sortable: true,
    },
    {
      header: "Reported",
      accessorKey: "reported_at" as const,
      cell: (row: typeof reports[0]) =>
        format(new Date(row.reported_at), "MMM d, yyyy"),
      sortable: true,
    },
    {
      header: "Repaired",
      cell: (row: typeof reports[0]) => (
        <StatusBadge variant={row.repaired_at ? "completed" : "pending"}>
          {row.repaired_at ? "Yes" : "No"}
        </StatusBadge>
      ),
      sortable: true,
      sortFn: (a: typeof reports[0], b: typeof reports[0]) => {
        const aRepaired = a.repaired_at ? 1 : 0;
        const bRepaired = b.repaired_at ? 1 : 0;
        return aRepaired - bRepaired;
      },
    },
    {
      header: "Actions",
      cell: (row: typeof reports[0]) => (
        <div className="flex gap-2">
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
      ),
      sortable: false,
    },
  ];

  const unrepairedCount = reports.filter((r) => !r.repaired_at).length;
  const totalRepairCost = reports
    .filter((r) => !r.repaired_at)
    .reduce((sum, r) => sum + (r.repair_cost || 0), 0);

  return (
    <AppLayout>
      <PageHeader title="Damage Reports" description="Track vehicle damage and repairs">
        <Dialog
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) resetForm();
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              New Report
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {editingId ? "Edit Damage Report" : "Create Damage Report"}
              </DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Vehicle *</Label>
                  <Select
                    value={form.vehicle_id}
                    onValueChange={(value) =>
                      setForm({ ...form, vehicle_id: value })
                    }
                    disabled={!!editingId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select vehicle" />
                    </SelectTrigger>
                    <SelectContent>
                      {vehicles.map((vehicle) => (
                        <SelectItem key={vehicle.id} value={vehicle.id}>
                          {vehicle.car_models?.brand} {vehicle.car_models?.model} -{" "}
                          {vehicle.license_plate}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Related Reservation (optional)</Label>
                  <Select
                    value={form.reservation_id || "none"}
                    onValueChange={(value) =>
                      setForm({ ...form, reservation_id: value === "none" ? "" : value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select reservation" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {reservations.map((res) => (
                        <SelectItem key={res.id} value={res.id}>
                          {res.reservation_number}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Damage Type *</Label>
                  <Select
                    value={form.damage_type}
                    onValueChange={(value) =>
                      setForm({ ...form, damage_type: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="scratch">Scratch</SelectItem>
                      <SelectItem value="dent">Dent</SelectItem>
                      <SelectItem value="crack">Crack</SelectItem>
                      <SelectItem value="broken_part">Broken Part</SelectItem>
                      <SelectItem value="mechanical">Mechanical Issue</SelectItem>
                      <SelectItem value="interior">Interior Damage</SelectItem>
                      <SelectItem value="tire">Tire Damage</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Severity</Label>
                  <Select
                    value={form.severity}
                    onValueChange={(value) =>
                      setForm({ ...form, severity: value as DamageSeverity })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="minor">Minor</SelectItem>
                      <SelectItem value="moderate">Moderate</SelectItem>
                      <SelectItem value="severe">Severe</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Location on Vehicle</Label>
                  <Input
                    value={form.location_on_vehicle}
                    onChange={(e) =>
                      setForm({ ...form, location_on_vehicle: e.target.value })
                    }
                    placeholder="e.g., Front bumper, Driver door"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Estimated Repair Cost</Label>
                  <Input
                    type="number"
                    value={form.repair_cost}
                    onChange={(e) =>
                      setForm({ ...form, repair_cost: parseFloat(e.target.value) })
                    }
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Description *</Label>
                <Textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Describe the damage in detail..."
                />
              </div>
              <div className="space-y-2">
                <Label>Notes</Label>
                <Textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
              <Button
                onClick={handleSubmit}
                disabled={createReport.isPending || updateReport.isPending}
              >
                {editingId ? "Update Report" : "Create Report"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </PageHeader>

      {/* Quick stats */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <div className="flex items-center gap-4 rounded-lg border bg-card p-4">
          <div className="rounded-full bg-destructive/10 p-3">
            <AlertTriangle className="h-5 w-5 text-destructive" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Unrepaired Damages</p>
            <p className="text-2xl font-bold">{unrepairedCount}</p>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-lg border bg-card p-4">
          <div className="rounded-full bg-warning/10 p-3">
            <AlertTriangle className="h-5 w-5 text-warning" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Est. Repair Cost</p>
            <p className="text-2xl font-bold">{formatCurrency(totalRepairCost)}</p>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <TableFilters
          filters={damageFilters}
          data={reports}
          onFilteredDataChange={handleFilteredReportsChange}
        />
        <DataTable
          columns={columns}
          data={filteredReports}
          emptyMessage="No damage reports match your filters."
          isLoading={isLoading}
        />
      </div>
    </AppLayout>
  );
};

export default DamageReports;
