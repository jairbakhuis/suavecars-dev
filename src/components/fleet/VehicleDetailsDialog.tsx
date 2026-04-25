import { useState, useMemo } from "react";
import { Vehicle, useUpdateVehicle } from "@/hooks/use-vehicles";
import { useReservations } from "@/hooks/use-reservations";
import { useVehicleInspections } from "@/hooks/use-vehicle-inspections";
import { useVehicleInsurance } from "@/hooks/use-vehicle-insurance";
import { useVehicleRoadTax } from "@/hooks/use-vehicle-road-tax";
import { useVehiclePeriodicInspections } from "@/hooks/use-vehicle-periodic-inspections";
import { useVehicleDamageReports } from "@/hooks/use-damage-reports";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { VehicleMaintenanceTab } from "./VehicleMaintenanceTab";
import { VehicleInsuranceTab } from "./VehicleInsuranceTab";
import { VehicleRoadTaxTab } from "./VehicleRoadTaxTab";
import { VehiclePeriodicInspectionTab } from "./VehiclePeriodicInspectionTab";
import { VehicleFinancialOverviewTab } from "./VehicleFinancialOverviewTab";
import { DamageReportEditDialog, useDamageEditDialog } from "./DamageReportEditDialog";
import { format } from "date-fns";
import {
  Car,
  Fuel,
  Calendar,
  Gauge,
  AlertTriangle,
  ClipboardCheck,
  FileText,
  Settings,
  Check,
  Wrench,
  Pencil,
  Trash2,
  Shield,
  Receipt,
  AlertTriangleIcon,
  DollarSign,
} from "lucide-react";
import vehicleDiagramImage from "@/assets/vehicle-damage-diagram.png";
import { getEffectiveStatus, isStatusOverdue } from "@/lib/vehicle-status-utils";
import { toast } from "sonner";

interface VehicleDetailsDialogProps {
  vehicle: Vehicle | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function VehicleDetailsDialog({
  vehicle,
  open,
  onOpenChange,
}: VehicleDetailsDialogProps) {
  const { data: damageReports = [], isLoading: damageLoading } =
    useVehicleDamageReports(vehicle?.id || "");
  const { data: inspections = [], isLoading: inspectionsLoading } =
    useVehicleInspections();
  const { data: insuranceRecords = [] } = useVehicleInsurance(vehicle?.id || "");
  const { data: roadTaxRecords = [] } = useVehicleRoadTax(vehicle?.id || "");
  const { data: periodicInspections = [] } = useVehiclePeriodicInspections(vehicle?.id || "");
  const { data: reservations = [] } = useReservations();

  const updateVehicle = useUpdateVehicle();
  const [markAvailableOpen, setMarkAvailableOpen] = useState(false);

  // Get the latest insurance expiry (records are ordered by end_date desc)
  const latestInsurance = insuranceRecords[0];
  const insuranceExpiry = latestInsurance?.end_date || null;

  // Get the latest road tax expiry (records are ordered by period_end desc)
  const latestRoadTax = roadTaxRecords[0];
  const registrationExpiry = latestRoadTax?.period_end || null;

  // Get the latest periodic inspection expiry
  const latestPeriodicInspection = periodicInspections[0];
  const inspectionExpiry = latestPeriodicInspection?.expiry_date || null;
  
  const {
    editingDamage,
    dialogOpen,
    setDialogOpen,
    dialogMode,
    openEdit,
    openRepair,
    openDelete,
    DeleteConfirmDialog,
  } = useDamageEditDialog();
  const vehicleInspections = inspections.filter(
    (i) => i.vehicle_id === vehicle?.id
  );

  const fuelLevelIndex = (level: string): number => {
    const map: Record<string, number> = {
      empty: 0, two_eighths: 1, quarter: 1, three_eighths: 2,
      half: 3, four_eighths: 3, five_eighths: 4,
      three_quarters: 5, six_eighths: 5, seven_eighths: 6, full: 7,
    };
    return map[level] ?? -1;
  };

  const inspectionGroups = useMemo(() => {
    if (!vehicleInspections.length) return [];
    const grouped: Record<string, { checkOut?: typeof vehicleInspections[0]; checkIn?: typeof vehicleInspections[0] }> = {};
    for (const insp of vehicleInspections) {
      const rid = insp.reservation_id;
      if (!grouped[rid]) grouped[rid] = {};
      if (insp.inspection_type === "check_out" || insp.inspection_type === "pickup") {
        grouped[rid].checkIn = insp;
      } else {
        grouped[rid].checkOut = insp;
      }
    }
    return Object.entries(grouped)
      .map(([reservationId, { checkOut, checkIn }]) => {
        const res = reservations.find((r) => r.id === reservationId);
        return { reservationId, checkOut, checkIn, reservation: res };
      })
      .sort((a, b) => {
        const dateA = a.checkOut?.inspected_at || a.checkIn?.inspected_at || "";
        const dateB = b.checkOut?.inspected_at || b.checkIn?.inspected_at || "";
        return dateB.localeCompare(dateA);
      });
  }, [vehicleInspections, reservations]);

  if (!vehicle) return null;

  const hasStatusDates = ["maintenance", "reserved"].includes(vehicle.status);
  const effectiveStatus = getEffectiveStatus(vehicle);
  const overdue = isStatusOverdue(vehicle);

  const handleMarkAvailable = async () => {
    try {
      await updateVehicle.mutateAsync({
        id: vehicle.id,
        status: "available",
        status_start_date: null,
        status_end_date: null,
        status_notes: null,
      } as any);
      toast.success("Vehicle marked as available");
      setMarkAvailableOpen(false);
    } catch (error) {
      toast.error("Failed to update vehicle status");
    }
  };

  const unrepairedDamages = damageReports.filter((r) => !r.repaired_at);
  const repairedDamages = damageReports.filter((r) => r.repaired_at);

  const vehicleName = vehicle.car_models
    ? `${vehicle.car_models.brand} ${vehicle.car_models.model}`
    : "Unknown Model";

  const fuelLevelLabel = (level: string) => {
    switch (level) {
      case "empty":
        return "Empty";
      case "two_eighths":
        return "2/8";
      case "quarter":
        return "2/8";
      case "three_eighths":
        return "3/8";
      case "half":
      case "four_eighths":
        return "4/8";
      case "five_eighths":
        return "5/8";
      case "six_eighths":
      case "three_quarters":
        return "6/8";
      case "seven_eighths":
        return "7/8";
      case "full":
        return "Full";
      default:
        return level;
    }
  };

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Car className="h-5 w-5" />
            {vehicleName} - {vehicle.license_plate}
          </DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="details" className="mt-4">
           <TabsList className="grid w-full grid-cols-3 sm:grid-cols-9 h-auto">
              <TabsTrigger value="details" className="text-xs sm:text-sm px-1 py-1.5">
                <FileText className="mr-1 h-3.5 w-3.5 sm:h-4 sm:w-4" />
                Details
              </TabsTrigger>
              <TabsTrigger value="financial" className="text-xs sm:text-sm px-1 py-1.5">
                <DollarSign className="mr-1 h-3.5 w-3.5 sm:h-4 sm:w-4" />
                Financial
              </TabsTrigger>
              <TabsTrigger value="insurance" className="text-xs sm:text-sm px-1 py-1.5">
                <Shield className="mr-1 h-3.5 w-3.5 sm:h-4 sm:w-4" />
                Insurance
              </TabsTrigger>
              <TabsTrigger value="road-tax" className="text-xs sm:text-sm px-1 py-1.5">
                <Receipt className="mr-1 h-3.5 w-3.5 sm:h-4 sm:w-4" />
                Tax
              </TabsTrigger>
              <TabsTrigger value="car-inspection" className="text-xs sm:text-sm px-1 py-1.5">
                <ClipboardCheck className="mr-1 h-3.5 w-3.5 sm:h-4 sm:w-4" />
                APK
              </TabsTrigger>
              <TabsTrigger value="maintenance" className="text-xs sm:text-sm px-1 py-1.5">
                <Wrench className="mr-1 h-3.5 w-3.5 sm:h-4 sm:w-4" />
                Maint.
              </TabsTrigger>
              <TabsTrigger value="damage" className="text-xs sm:text-sm px-1 py-1.5">
                <AlertTriangle className="mr-1 h-3.5 w-3.5 sm:h-4 sm:w-4" />
                Damage
              </TabsTrigger>
              <TabsTrigger value="inspections" className="text-xs sm:text-sm px-1 py-1.5">
                <ClipboardCheck className="mr-1 h-3.5 w-3.5 sm:h-4 sm:w-4" />
                P/R
              </TabsTrigger>
              <TabsTrigger value="specs" className="text-xs sm:text-sm px-1 py-1.5">
                <Settings className="mr-1 h-3.5 w-3.5 sm:h-4 sm:w-4" />
                Specs
              </TabsTrigger>
            </TabsList>

          {/* Status Banner for maintenance/reserved */}
          {hasStatusDates && effectiveStatus !== "available" && (
            <div className={`rounded-lg border p-3 flex items-center justify-between ${overdue ? "border-destructive bg-destructive/10" : "border-warning bg-warning/10"}`}>
              <div className="space-y-0.5">
                <p className="text-sm font-medium">
                  {vehicle.status === "maintenance" ? "🔧 Maintenance" : "🔒 Reserved"}
                  {vehicle.status_start_date && vehicle.status_end_date
                    ? ` · ${format(new Date(vehicle.status_start_date), "MMM d")} — ${format(new Date(vehicle.status_end_date), "MMM d, yyyy")}`
                    : vehicle.status_start_date
                    ? ` · from ${format(new Date(vehicle.status_start_date), "MMM d, yyyy")}`
                    : ""}
                  {!vehicle.status_end_date && " · no end date"}
                  {overdue && " · OVERDUE"}
                </p>
                {vehicle.status_notes && (
                  <p className="text-xs text-muted-foreground">{vehicle.status_notes}</p>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setMarkAvailableOpen(true)}
              >
                Mark as Available
              </Button>
            </div>
          )}

          {/* Details Tab */}
          <TabsContent value="details" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Vehicle Info */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">
                    Vehicle Information
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">License Plate</span>
                    <span className="font-medium">{vehicle.license_plate}</span>
                  </div>
                  <Separator />
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Color</span>
                    <span>{vehicle.color || "-"}</span>
                  </div>
                  <Separator />
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">VIN</span>
                    <span className="font-mono text-sm">
                      {vehicle.vin || "-"}
                    </span>
                  </div>
                  <Separator />
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Status</span>
                    <StatusBadge variant={vehicle.status}>
                      {vehicle.status}
                    </StatusBadge>
                  </div>
                  {vehicle.status === "sold" && vehicle.sold_amount && (
                    <>
                      <Separator />
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Sold Amount</span>
                        <span className="font-medium">{vehicle.sold_amount.toLocaleString()}</span>
                      </div>
                      {vehicle.sold_at && (
                        <>
                          <Separator />
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Sold Date</span>
                            <span>{format(new Date(vehicle.sold_at), "MMM d, yyyy")}</span>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>

              {/* Stats Card */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">
                    Current Status
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
                    <Gauge className="h-8 w-8 text-primary" />
                    <div>
                      <p className="text-2xl font-bold">
                        {vehicle.mileage?.toLocaleString() || 0}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Current Mileage (km)
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-3 rounded-lg bg-muted/50 text-center">
                      <p className="text-lg font-semibold text-destructive">
                        {unrepairedDamages.length}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Active Damages
                      </p>
                    </div>
                    <div className="p-3 rounded-lg bg-muted/50 text-center">
                      <p className="text-lg font-semibold">
                        {vehicleInspections.length}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Inspections
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Expiry Dates */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Calendar className="h-4 w-4" />
                  Important Dates
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="flex justify-between p-3 rounded-lg border">
                    <span className="text-muted-foreground">
                      Insurance Expiry
                    </span>
                    <span
                      className={
                        insuranceExpiry &&
                        new Date(insuranceExpiry) < new Date()
                          ? "text-destructive font-medium"
                          : ""
                      }
                    >
                      {insuranceExpiry
                        ? format(new Date(insuranceExpiry), "MMM d, yyyy")
                        : "Not set"}
                    </span>
                  </div>
                  <div className="flex justify-between p-3 rounded-lg border">
                    <span className="text-muted-foreground">
                      Road Tax Expiry
                    </span>
                    <span
                      className={
                        registrationExpiry &&
                        new Date(registrationExpiry) < new Date()
                          ? "text-destructive font-medium"
                          : ""
                      }
                    >
                      {registrationExpiry
                        ? format(
                            new Date(registrationExpiry),
                            "MMM d, yyyy"
                          )
                        : "Not set"}
                    </span>
                  </div>
                  <div className="flex justify-between p-3 rounded-lg border">
                    <span className="text-muted-foreground">
                      Inspection Expiry
                    </span>
                    <span
                      className={
                        inspectionExpiry &&
                        new Date(inspectionExpiry) < new Date()
                          ? "text-destructive font-medium"
                          : ""
                      }
                    >
                      {inspectionExpiry
                        ? format(new Date(inspectionExpiry), "MMM d, yyyy")
                        : "Not set"}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Notes */}
            {vehicle.notes && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Notes</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    {vehicle.notes}
                  </p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Financial Tab */}
          <TabsContent value="financial">
            <VehicleFinancialOverviewTab vehicle={vehicle} />
          </TabsContent>

          {/* Insurance Tab */}
          <TabsContent value="insurance">
            <VehicleInsuranceTab vehicle={vehicle} />
          </TabsContent>

          {/* Road Tax Tab */}
          <TabsContent value="road-tax">
            <VehicleRoadTaxTab vehicle={vehicle} />
          </TabsContent>

          {/* Car Inspection Tab */}
          <TabsContent value="car-inspection">
            <VehiclePeriodicInspectionTab vehicle={vehicle} />
          </TabsContent>

          {/* Maintenance Tab */}
          <TabsContent value="maintenance">
            <VehicleMaintenanceTab vehicle={vehicle} />
          </TabsContent>

          {/* Damage Reports Tab */}
          <TabsContent value="damage">
            <ScrollArea className="h-[60vh] pr-4">
              <div className="space-y-4">
                {damageLoading ? (
                  <div className="flex h-48 items-center justify-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
                  </div>
                ) : damageReports.length === 0 ? (
                  <Card>
                    <CardContent className="flex h-48 items-center justify-center text-muted-foreground">
                      <div className="text-center">
                        <Check className="mx-auto h-12 w-12 text-primary mb-2" />
                        <p>No damage reports for this vehicle</p>
                      </div>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                {/* Vehicle Damage Diagram with Markers */}
                {unrepairedDamages.length > 0 && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium">
                        Damage Locations
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="relative bg-white rounded-lg">
                        <img
                          src={vehicleDiagramImage}
                          alt="Vehicle damage diagram"
                          className="w-full h-auto"
                          draggable={false}
                        />
                        {/* Damage Markers overlay */}
                        {unrepairedDamages
                          .filter((d) => d.marker_x !== null && d.marker_y !== null)
                          .map((damage, index) => (
                            <div
                              key={damage.id}
                              className="absolute w-6 h-6 -ml-3 -mt-3 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center text-xs font-bold shadow-md border-2 border-white"
                              style={{
                                left: `${damage.marker_x}%`,
                                top: `${damage.marker_y}%`,
                              }}
                              title={`${damage.damage_type.replace("_", " ")} - ${damage.severity}`}
                            >
                              {index + 1}
                            </div>
                          ))}
                      </div>
                    </CardContent>
                  </Card>
                )}
                {unrepairedDamages.length > 0 && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium text-destructive">
                        Active Damages ({unrepairedDamages.length})
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {unrepairedDamages.map((damage) => (
                          <div
                            key={damage.id}
                            className="rounded-lg border border-destructive/50 bg-destructive/5 p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-medium capitalize">
                                {damage.damage_type.replace("_", " ")}
                              </span>
                              <StatusBadge variant={damage.severity}>
                                {damage.severity}
                              </StatusBadge>
                            </div>
                            {damage.location_on_vehicle && (
                              <p className="text-xs text-muted-foreground">
                                📍 {damage.location_on_vehicle}
                              </p>
                            )}
                            <p className="text-sm">{damage.description}</p>
                            <div className="flex justify-between text-xs text-muted-foreground">
                              <span>
                                Reported:{" "}
                                {format(
                                  new Date(damage.reported_at),
                                  "MMM d, yyyy"
                                )}
                              </span>
                              {damage.repair_cost && (
                                <span className="font-medium">
                                  Est. Cost: €{damage.repair_cost}
                                </span>
                              )}
                            </div>
                            {/* Action Buttons */}
                            <div className="flex gap-2 pt-2 border-t border-destructive/20">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openEdit(damage)}
                                className="flex-1"
                              >
                                <Pencil className="h-3.5 w-3.5 mr-1" />
                                Edit
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openRepair(damage)}
                                className="flex-1"
                              >
                                <Wrench className="h-3.5 w-3.5 mr-1" />
                                Repaired
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openDelete(damage)}
                                className="text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {repairedDamages.length > 0 && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium text-primary">
                        Repaired Damages ({repairedDamages.length})
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {repairedDamages.map((damage) => (
                          <div
                            key={damage.id}
                            className="rounded-lg border p-3 space-y-2 opacity-75"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-medium capitalize">
                                {damage.damage_type.replace("_", " ")}
                              </span>
                              <div className="flex items-center gap-2">
                                <Check className="h-4 w-4 text-primary" />
                                <span className="text-xs text-primary">
                                  Repaired
                                </span>
                              </div>
                            </div>
                            <p className="text-sm">{damage.description}</p>
                            <div className="flex justify-between text-xs text-muted-foreground">
                              <span>
                                Repaired:{" "}
                                {damage.repaired_at &&
                                  format(
                                    new Date(damage.repaired_at),
                                    "MMM d, yyyy"
                                  )}
                              </span>
                              {damage.repair_cost && (
                                <span>Cost: €{damage.repair_cost}</span>
                              )}
                            </div>
                            {/* Action Buttons for repaired damages */}
                            <div className="flex gap-2 pt-2 border-t">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openEdit(damage)}
                                className="flex-1"
                              >
                                <Pencil className="h-3.5 w-3.5 mr-1" />
                                Edit
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openDelete(damage)}
                                className="text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </>
                )}
              </div>
            </ScrollArea>
          </TabsContent>

          {/* Inspections Tab */}
          <TabsContent value="inspections" className="space-y-4">
            {inspectionsLoading ? (
              <div className="flex h-48 items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
              </div>
            ) : inspectionGroups.length === 0 ? (
              <Card>
                <CardContent className="flex h-48 items-center justify-center text-muted-foreground">
                  No inspections recorded for this vehicle
                </CardContent>
              </Card>
            ) : (
              <ScrollArea className="h-[420px] pr-4">
                <div className="space-y-4">
                  {inspectionGroups.map(({ reservationId, checkOut, checkIn, reservation }) => {
                    const clientName = reservation?.clients
                      ? `${reservation.clients.first_name} ${reservation.clients.last_name}`
                      : null;
                    const resNumber = reservation?.reservation_number || reservationId.slice(0, 8);
                    const dateRange = reservation
                      ? `${format(new Date(reservation.start_date), "MMM d")} – ${format(new Date(reservation.end_date), "MMM d, yyyy")}`
                      : null;

                    const kmDriven = checkIn && checkOut ? checkOut.mileage - checkIn.mileage : null;
                    const fuelDelta = checkIn && checkOut
                      ? fuelLevelIndex(checkOut.fuel_level) - fuelLevelIndex(checkIn.fuel_level)
                      : null;

                    const renderTile = (
                      inspection: typeof vehicleInspections[0] | undefined,
                      label: string,
                      accentClass: string,
                      pendingText: string
                    ) => {
                      if (!inspection) {
                        return (
                          <div className={`rounded-lg border-2 border-dashed p-4 flex items-center justify-center text-muted-foreground text-sm ${accentClass}`}>
                            {pendingText}
                          </div>
                        );
                      }
                      return (
                        <div className={`rounded-lg border p-4 space-y-2 ${accentClass}`}>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold uppercase tracking-wide">{label}</span>
                            <span className="text-xs text-muted-foreground">
                              {format(new Date(inspection.inspected_at), "MMM d, yyyy HH:mm")}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-sm">
                            <div className="flex items-center gap-1.5">
                              <Gauge className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>{inspection.mileage.toLocaleString()} km</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Fuel className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>{fuelLevelLabel(inspection.fuel_level)}</span>
                            </div>
                          </div>
                          {(inspection.exterior_condition || inspection.interior_condition) && (
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              {inspection.exterior_condition && (
                                <div><span className="text-muted-foreground">Ext:</span> {inspection.exterior_condition}</div>
                              )}
                              {inspection.interior_condition && (
                                <div><span className="text-muted-foreground">Int:</span> {inspection.interior_condition}</div>
                              )}
                            </div>
                          )}
                          {inspection.notes && (
                            <p className="text-xs text-muted-foreground border-t pt-1.5 mt-1">
                              {inspection.notes}
                            </p>
                          )}
                        </div>
                      );
                    };

                    return (
                      <Card key={reservationId}>
                        <CardHeader className="pb-2 pt-3 px-4">
                          <div className="flex items-center justify-between text-sm">
                            <div className="flex items-center gap-2 font-medium">
                              <ClipboardCheck className="h-4 w-4 text-muted-foreground" />
                              {resNumber}
                              {clientName && <span className="text-muted-foreground font-normal">· {clientName}</span>}
                            </div>
                            {dateRange && (
                              <span className="text-xs text-muted-foreground">{dateRange}</span>
                            )}
                          </div>
                        </CardHeader>
                        <CardContent className="px-4 pb-3 space-y-2">
                          <div className="grid grid-cols-2 gap-3">
                            {renderTile(checkIn, "Check-In", "bg-emerald-50/50 dark:bg-emerald-950/20", "N/A")}
                            {renderTile(checkOut, "Check-Out", "bg-blue-50/50 dark:bg-blue-950/20", "Pending return")}
                          </div>
                          {kmDriven !== null && (
                            <div className="flex items-center justify-end gap-4 text-xs text-muted-foreground pt-1">
                              <span>Δ {kmDriven.toLocaleString()} km</span>
                              {fuelDelta !== null && (
                                <span>Fuel: {fuelDelta > 0 ? "+" : ""}{fuelDelta}/8</span>
                              )}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </ScrollArea>
            )}
          </TabsContent>

          {/* Specs Tab */}
          <TabsContent value="specs" className="space-y-4">
            {vehicle.car_models ? (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">
                    Car Model Specifications
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Brand</span>
                        <span className="font-medium">
                          {vehicle.car_models.brand}
                        </span>
                      </div>
                      <Separator />
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Model</span>
                        <span>{vehicle.car_models.model}</span>
                      </div>
                      <Separator />
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Year</span>
                        <span>{vehicle.car_models.year || "-"}</span>
                      </div>
                      <Separator />
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Category</span>
                        <span className="capitalize">
                          {vehicle.car_models.category || "-"}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Seats</span>
                        <span>{vehicle.car_models.seats || "-"}</span>
                      </div>
                      <Separator />
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          Transmission
                        </span>
                        <span className="capitalize">
                          {vehicle.car_models.transmission || "-"}
                        </span>
                      </div>
                      <Separator />
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Fuel Type</span>
                        <span className="capitalize">
                          {vehicle.car_models.fuel_type || "-"}
                        </span>
                      </div>
                      <Separator />
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Daily Rate</span>
                        <span className="font-medium">
                          ${vehicle.car_models.daily_rate}/day
                        </span>
                      </div>
                    </div>
                  </div>

                  {vehicle.car_models.features &&
                    vehicle.car_models.features.length > 0 && (
                      <>
                        <Separator className="my-4" />
                        <div>
                          <p className="text-sm text-muted-foreground mb-2">
                            Features
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {vehicle.car_models.features.map((feature, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-1 rounded-full bg-muted text-xs"
                              >
                                {feature}
                              </span>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="flex h-48 items-center justify-center text-muted-foreground">
                  No car model information available
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>

    {/* Damage Edit Dialog */}
    <DamageReportEditDialog
      damage={editingDamage}
      open={dialogOpen}
      onOpenChange={setDialogOpen}
      mode={dialogMode}
    />

    {/* Delete Confirmation Dialog */}
    <DeleteConfirmDialog />

    {/* Mark as Available confirmation */}
    <AlertDialog open={markAvailableOpen} onOpenChange={setMarkAvailableOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Mark Vehicle as Available</AlertDialogTitle>
          <AlertDialogDescription>
            This will clear the {vehicle?.status} status, date range, and notes. The vehicle will become available for bookings immediately.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleMarkAvailable}>
            Confirm
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
