import { useState } from "react";
import { Vehicle, useVehicle } from "@/hooks/use-vehicles";
import {
  useVehicleMaintenance,
  useMaintenanceStats,
  useDeleteMaintenance,
  checkMaintenanceStatus,
  VehicleMaintenance,
} from "@/hooks/use-maintenance";
import { useBusinessSettings } from "@/hooks/use-settings";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { StatusBadge } from "@/components/ui/status-badge";
import { Separator } from "@/components/ui/separator";
import { MaintenanceRecordDialog } from "./MaintenanceRecordDialog";
import { format } from "date-fns";
import {
  Wrench,
  Plus,
  DollarSign,
  Gauge,
  AlertTriangle,
  Check,
  FileText,
  Trash2,
  ExternalLink,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";

interface VehicleMaintenanceTabProps {
  vehicle: Vehicle;
}

export function VehicleMaintenanceTab({ vehicle: vehicleProp }: VehicleMaintenanceTabProps) {
  // Fetch fresh vehicle data to ensure we have the latest last_maintenance_km
  const { data: freshVehicle } = useVehicle(vehicleProp.id);
  const vehicle = freshVehicle || vehicleProp;
  
  const { data: maintenance = [], isLoading } = useVehicleMaintenance(vehicle.id);
  const stats = useMaintenanceStats(vehicle.id);
  const deleteMaintenance = useDeleteMaintenance();
  const { data: settings = [] } = useBusinessSettings();
  
  const [recordDialogOpen, setRecordDialogOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<VehicleMaintenance | null>(null);

  const intervalSetting = settings.find((s) => s.key === "maintenance_interval_km");
  const reminderSetting = settings.find((s) => s.key === "maintenance_reminder_km");
  
  const intervalKm = parseInt(intervalSetting?.value || "10000");
  const reminderKm = parseInt(reminderSetting?.value || "1000");

  const maintenanceStatus = checkMaintenanceStatus(
    vehicle.mileage || 0,
    vehicle.last_maintenance_km || 0,
    intervalKm,
    reminderKm
  );

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this maintenance record?")) return;
    try {
      await deleteMaintenance.mutateAsync(id);
      toast.success("Maintenance record deleted");
    } catch (error) {
      toast.error("Failed to delete maintenance record");
    }
  };

  const handleEdit = (record: VehicleMaintenance) => {
    setEditingRecord(record);
    setRecordDialogOpen(true);
  };

  const handleDialogClose = (open: boolean) => {
    setRecordDialogOpen(open);
    if (!open) {
      setEditingRecord(null);
    }
  };

  const getMaintenanceTypeStyles = (type: string) => {
    switch (type) {
      case "preventive":
        return "bg-primary/10 text-primary border-primary/20";
      case "repair":
        return "bg-amber-500/10 text-amber-700 border-amber-500/20";
      case "damage_repair":
        return "bg-destructive/10 text-destructive border-destructive/20";
      default:
        return "";
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-48 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Maintenance Status Card */}
      <Card className={maintenanceStatus.needsMaintenance ? "border-destructive" : maintenanceStatus.isDueSoon ? "border-amber-500" : ""}>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Gauge className="h-4 w-4" />
            Maintenance Status
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Current Mileage</p>
              <p className="text-lg font-semibold">
                {(vehicle.mileage || 0).toLocaleString()} km
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Last Service At</p>
              <p className="text-lg font-semibold">
                {((vehicle as any).last_maintenance_km || 0).toLocaleString()} km
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Next Service In</p>
              <p className={`text-lg font-semibold ${
                maintenanceStatus.needsMaintenance 
                  ? "text-destructive" 
                  : maintenanceStatus.isDueSoon 
                    ? "text-amber-600" 
                    : "text-green-600"
              }`}>
                {maintenanceStatus.kmRemaining > 0 
                  ? `${maintenanceStatus.kmRemaining.toLocaleString()} km`
                  : "Overdue!"
                }
              </p>
            </div>
          </div>
          
          {(maintenanceStatus.needsMaintenance || maintenanceStatus.isDueSoon) && (
            <div className={`mt-4 flex items-center gap-2 rounded-lg p-3 ${
              maintenanceStatus.needsMaintenance 
                ? "bg-destructive/10 text-destructive" 
                : "bg-amber-500/10 text-amber-700"
            }`}>
              <AlertTriangle className="h-4 w-4" />
              <span className="text-sm font-medium">
                {maintenanceStatus.needsMaintenance 
                  ? "Maintenance is overdue! Please schedule service immediately."
                  : `Maintenance due soon. Only ${maintenanceStatus.kmRemaining.toLocaleString()} km remaining.`
                }
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Cost Summary */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <DollarSign className="h-4 w-4" />
              Cost Summary
            </CardTitle>
            <Button size="sm" onClick={() => setRecordDialogOpen(true)}>
              <Plus className="mr-1 h-4 w-4" />
              Add Record
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-4 gap-4">
            <div className="rounded-lg bg-muted/50 p-3 text-center">
              <p className="text-2xl font-bold">${stats.totalMaintenanceCost.toFixed(2)}</p>
              <p className="text-xs text-muted-foreground">Preventive</p>
            </div>
            <div className="rounded-lg bg-muted/50 p-3 text-center">
              <p className="text-2xl font-bold">${stats.totalRepairCost.toFixed(2)}</p>
              <p className="text-xs text-muted-foreground">Repairs</p>
            </div>
            <div className="rounded-lg bg-muted/50 p-3 text-center">
              <p className="text-2xl font-bold">${stats.totalDamageRepairCost.toFixed(2)}</p>
              <p className="text-xs text-muted-foreground">Damage Repairs</p>
            </div>
            <div className="rounded-lg bg-primary/10 p-3 text-center">
              <p className="text-2xl font-bold text-primary">${stats.totalCost.toFixed(2)}</p>
              <p className="text-xs text-muted-foreground">Total Cost</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Maintenance History */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Wrench className="h-4 w-4" />
            Maintenance History ({maintenance.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {maintenance.length === 0 ? (
            <div className="flex h-32 items-center justify-center text-muted-foreground">
              <div className="text-center">
                <Wrench className="mx-auto h-8 w-8 mb-2 opacity-50" />
                <p>No maintenance records yet</p>
              </div>
            </div>
          ) : (
            <ScrollArea className="h-[300px] pr-4">
              <div className="space-y-3">
                {maintenance.map((record) => (
                  <div
                    key={record.id}
                    className={`rounded-lg border p-3 space-y-2 ${getMaintenanceTypeStyles(record.maintenance_type)}`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-medium capitalize">
                          {record.maintenance_type.replace("_", " ")}
                        </span>
                        <span className="text-sm font-semibold">
                          ${record.cost.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-xs text-muted-foreground">
                          {format(new Date(record.service_date), "MMM d, yyyy")}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => handleEdit(record)}
                          title="Edit record"
                        >
                          <Pencil className="h-3 w-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => handleDelete(record.id)}
                          title="Delete record"
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                    
                    <p className="text-sm">{record.description}</p>
                    
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>Mileage: {record.mileage_at_service.toLocaleString()} km</span>
                      {record.service_provider && (
                        <span>Provider: {record.service_provider}</span>
                      )}
                    </div>
                    
                    {record.documents && record.documents.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {record.documents.map((doc, index) => (
                          <a
                            key={index}
                            href={doc}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                          >
                            <FileText className="h-3 w-3" />
                            Document {index + 1}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ))}
                      </div>
                    )}
                    
                    {record.notes && (
                      <p className="text-xs text-muted-foreground italic">
                        {record.notes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      <MaintenanceRecordDialog
        vehicle={vehicle}
        open={recordDialogOpen}
        onOpenChange={handleDialogClose}
        editRecord={editingRecord}
      />
    </div>
  );
}
