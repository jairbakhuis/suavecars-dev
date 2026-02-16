import { useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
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

const DamageReports = () => {
  const { t } = useTranslation();

  const damageFilters: FilterConfig[] = [
    {
      id: "search",
      label: t("common.search"),
      type: "search",
      placeholder: t("damageReports.searchReports"),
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
      label: t("damageReports.damageType"),
      type: "select",
      options: [
        { label: t("damageReports.severity.minor"), value: "minor" },
        { label: t("damageReports.severity.moderate"), value: "moderate" },
        { label: t("damageReports.severity.severe"), value: "severe" },
      ],
    },
  ];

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
      toast.error(t("messages.saveFailed"));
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
        toast.success(t("messages.updateSuccess"));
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
        toast.success(t("messages.saveSuccess"));
      }
      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error(t("messages.saveFailed"));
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
    if (!confirm(t("damageReports.deleteConfirm"))) return;
    try {
      await deleteReport.mutateAsync(id);
      toast.success(t("messages.deleteSuccess"));
    } catch (error) {
      toast.error(t("messages.deleteFailed"));
    }
  };

  const columns = [
    {
      header: t("common.vehicle"),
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
      header: t("damageReports.damageType"),
      accessorKey: "damage_type" as const,
      cell: (row: typeof reports[0]) => t(`damageReports.damageTypes.${row.damage_type}`, row.damage_type),
      sortable: true,
    },
    {
      header: t("common.status"),
      accessorKey: "severity" as const,
      cell: (row: typeof reports[0]) => (
        <StatusBadge variant={row.severity}>{t(`damageReports.severity.${row.severity}`)}</StatusBadge>
      ),
      sortable: true,
    },
    {
      header: t("damageReports.location"),
      accessorKey: "location_on_vehicle" as const,
      cell: (row: typeof reports[0]) => row.location_on_vehicle || "-",
      sortable: true,
    },
    {
      header: t("damageReports.repairCost"),
      accessorKey: "repair_cost" as const,
      cell: (row: typeof reports[0]) =>
        row.repair_cost ? formatCurrency(row.repair_cost) : "-",
      sortable: true,
    },
    {
      header: t("common.reported"),
      accessorKey: "reported_at" as const,
      cell: (row: typeof reports[0]) =>
        format(new Date(row.reported_at), "MMM d, yyyy"),
      sortable: true,
    },
    {
      header: t("common.repaired"),
      cell: (row: typeof reports[0]) => (
        <StatusBadge variant={row.repaired_at ? "completed" : "pending"}>
          {row.repaired_at ? t("common.yes") : t("common.no")}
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
      header: t("common.actions"),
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
      <PageHeader title={t("damageReports.title")} description={t("damageReports.description")}>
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
              {t("damageReports.newReport")}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {editingId ? t("damageReports.editReport") : t("damageReports.createReport")}
              </DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t("common.vehicle")} *</Label>
                  <Select
                    value={form.vehicle_id}
                    onValueChange={(value) =>
                      setForm({ ...form, vehicle_id: value })
                    }
                    disabled={!!editingId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t("damageReports.selectVehicle")} />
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
                  <Label>{t("damageReports.relatedReservation")}</Label>
                  <Select
                    value={form.reservation_id || "none"}
                    onValueChange={(value) =>
                      setForm({ ...form, reservation_id: value === "none" ? "" : value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t("damageReports.selectReservation")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t("common.none")}</SelectItem>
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
                  <Label>{t("damageReports.damageType")} *</Label>
                  <Select
                    value={form.damage_type}
                    onValueChange={(value) =>
                      setForm({ ...form, damage_type: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t("damageReports.selectType")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="scratch">{t("damageReports.damageTypes.scratch")}</SelectItem>
                      <SelectItem value="dent">{t("damageReports.damageTypes.dent")}</SelectItem>
                      <SelectItem value="crack">{t("damageReports.damageTypes.crack")}</SelectItem>
                      <SelectItem value="broken_part">{t("damageReports.damageTypes.broken_part")}</SelectItem>
                      <SelectItem value="mechanical">{t("damageReports.damageTypes.mechanical")}</SelectItem>
                      <SelectItem value="interior">{t("damageReports.damageTypes.interior")}</SelectItem>
                      <SelectItem value="tire">{t("damageReports.damageTypes.tire")}</SelectItem>
                      <SelectItem value="other">{t("damageReports.damageTypes.other")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{t("common.status")}</Label>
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
                      <SelectItem value="minor">{t("damageReports.severity.minor")}</SelectItem>
                      <SelectItem value="moderate">{t("damageReports.severity.moderate")}</SelectItem>
                      <SelectItem value="severe">{t("damageReports.severity.severe")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t("damageReports.location")}</Label>
                  <Input
                    value={form.location_on_vehicle}
                    onChange={(e) =>
                      setForm({ ...form, location_on_vehicle: e.target.value })
                    }
                    placeholder={t("damageReports.locationPlaceholder")}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("damageReports.estimatedRepairCost")}</Label>
                  <Input
                    type="number"
                    value={form.repair_cost || ""}
                    onChange={(e) =>
                      setForm({ ...form, repair_cost: e.target.value ? parseFloat(e.target.value) : 0 })
                    }
                    placeholder="0.00"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t("common.description")} *</Label>
                <Textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder={t("damageReports.descriptionPlaceholder")}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("common.notes")}</Label>
                <Textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
              <Button
                onClick={handleSubmit}
                disabled={createReport.isPending || updateReport.isPending}
              >
                {editingId ? t("damageReports.editReport") : t("damageReports.createReport")}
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
            <p className="text-sm text-muted-foreground">{t("damageReports.unrepairedDamages")}</p>
            <p className="text-2xl font-bold">{unrepairedCount}</p>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-lg border bg-card p-4">
          <div className="rounded-full bg-warning/10 p-3">
            <AlertTriangle className="h-5 w-5 text-warning" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">{t("damageReports.estRepairCost")}</p>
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
          emptyMessage={t("damageReports.noMatchingReports")}
          isLoading={isLoading}
        />
      </div>
    </AppLayout>
  );
};

export default DamageReports;
