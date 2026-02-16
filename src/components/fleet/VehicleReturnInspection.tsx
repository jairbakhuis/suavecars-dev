import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  useVehicleDamageReports,
  useCreateDamageReport,
  DamageSeverity,
  DamageReport,
} from "@/hooks/use-damage-reports";
import { Vehicle } from "@/hooks/use-vehicles";
import { useReservations } from "@/hooks/use-reservations";
import { useCurrency } from "@/hooks/use-currency";
import { AlertTriangle, Check, Plus, Clock, ArrowRight } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

interface VehicleReturnInspectionProps {
  vehicle: Vehicle;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const DAMAGE_TYPES = [
  { value: "scratch", label: "Scratch" },
  { value: "dent", label: "Dent" },
  { value: "crack", label: "Crack" },
  { value: "broken_part", label: "Broken Part" },
  { value: "mechanical", label: "Mechanical Issue" },
  { value: "interior", label: "Interior Damage" },
  { value: "tire", label: "Tire Damage" },
  { value: "other", label: "Other" },
];

const VEHICLE_LOCATIONS = [
  "Front bumper",
  "Rear bumper",
  "Front left door",
  "Front right door",
  "Rear left door",
  "Rear right door",
  "Hood",
  "Trunk",
  "Roof",
  "Left mirror",
  "Right mirror",
  "Windshield",
  "Rear window",
  "Left headlight",
  "Right headlight",
  "Left taillight",
  "Right taillight",
  "Front left wheel",
  "Front right wheel",
  "Rear left wheel",
  "Rear right wheel",
  "Interior - Dashboard",
  "Interior - Seats",
  "Interior - Floor",
  "Interior - Ceiling",
  "Other",
];

export function VehicleReturnInspection({
  vehicle,
  open,
  onOpenChange,
}: VehicleReturnInspectionProps) {
  const { data: damageReports = [], isLoading } = useVehicleDamageReports(vehicle.id);
  const { data: reservations = [] } = useReservations();
  const createReport = useCreateDamageReport();
  const { format: formatCurrency } = useCurrency();

  // Find the last/most recent damage report for comparison
  const lastReport = damageReports.length > 0 ? damageReports[0] : null;
  const unrepairedDamages = damageReports.filter((r) => !r.repaired_at);

  // Form for new damage report
  const [newDamages, setNewDamages] = useState<Array<{
    damage_type: string;
    severity: DamageSeverity;
    location_on_vehicle: string;
    description: string;
    repair_cost: number;
  }>>([]);

  const [currentDamage, setCurrentDamage] = useState({
    damage_type: "",
    severity: "minor" as DamageSeverity,
    location_on_vehicle: "",
    description: "",
    repair_cost: 0,
  });

  const [reservationId, setReservationId] = useState("");
  const [notes, setNotes] = useState("");

  // Filter reservations for this vehicle
  const vehicleReservations = reservations.filter(
    (r) => r.vehicle_id === vehicle.id && (r.status === "active" || r.status === "completed")
  );

  const addDamage = () => {
    if (!currentDamage.damage_type || !currentDamage.description) {
      toast.error("Please fill in damage type and description");
      return;
    }
    setNewDamages([...newDamages, currentDamage]);
    setCurrentDamage({
      damage_type: "",
      severity: "minor",
      location_on_vehicle: "",
      description: "",
      repair_cost: 0,
    });
    toast.success("Damage added to inspection");
  };

  const removeDamage = (index: number) => {
    setNewDamages(newDamages.filter((_, i) => i !== index));
  };

  const submitInspection = async () => {
    if (newDamages.length === 0) {
      toast.info("No new damages to report. Vehicle returned in good condition.");
      onOpenChange(false);
      return;
    }

    try {
      for (const damage of newDamages) {
        await createReport.mutateAsync({
          vehicle_id: vehicle.id,
          reservation_id: reservationId || null,
          reported_at: new Date().toISOString(),
          damage_type: damage.damage_type,
          severity: damage.severity,
          location_on_vehicle: damage.location_on_vehicle || null,
          description: damage.description,
          repair_cost: damage.repair_cost || null,
          repaired_at: null,
          images: null,
          notes: notes || null,
          marker_x: null,
          marker_y: null,
        });
      }
      toast.success(`${newDamages.length} damage report(s) created`);
      setNewDamages([]);
      setNotes("");
      onOpenChange(false);
    } catch (error) {
      toast.error("Failed to submit inspection");
    }
  };

  const vehicleName = vehicle.car_models
    ? `${vehicle.car_models.brand} ${vehicle.car_models.model}`
    : "Unknown";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-warning" />
            Return Inspection: {vehicleName} ({vehicle.license_plate})
          </DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="compare" className="mt-4">
          <TabsList className="grid w-full grid-cols-1 sm:grid-cols-3">
            <TabsTrigger value="compare">Compare Previous</TabsTrigger>
            <TabsTrigger value="new">Add New Damage</TabsTrigger>
            <TabsTrigger value="history">Full History</TabsTrigger>
          </TabsList>

          {/* Compare with Previous Report */}
          <TabsContent value="compare" className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Previous State */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    Previous Condition
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {unrepairedDamages.length === 0 ? (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
                      <Check className="h-4 w-4 text-green-500" />
                      No existing damage on record
                    </div>
                  ) : (
                    <ScrollArea className="h-[250px] pr-4">
                      <div className="space-y-3">
                        {unrepairedDamages.map((damage) => (
                          <div
                            key={damage.id}
                            className="rounded-lg border p-3 space-y-2"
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
                            <p className="text-xs text-muted-foreground">
                              Reported: {format(new Date(damage.reported_at), "MMM d, yyyy")}
                            </p>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  )}
                </CardContent>
              </Card>

              {/* Current Inspection (New damages) */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <ArrowRight className="h-4 w-4" />
                    Current Inspection ({newDamages.length} new)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {newDamages.length === 0 ? (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
                      <Check className="h-4 w-4 text-green-500" />
                      No new damage added yet
                    </div>
                  ) : (
                    <ScrollArea className="h-[250px] pr-4">
                      <div className="space-y-3">
                        {newDamages.map((damage, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg border border-destructive/50 bg-destructive/5 p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-medium capitalize">
                                {damage.damage_type.replace("_", " ")}
                              </span>
                              <div className="flex items-center gap-2">
                                <StatusBadge variant={damage.severity}>
                                  {damage.severity}
                                </StatusBadge>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 w-6 p-0 text-destructive"
                                  onClick={() => removeDamage(idx)}
                                >
                                  ×
                                </Button>
                              </div>
                            </div>
                            {damage.location_on_vehicle && (
                              <p className="text-xs text-muted-foreground">
                                📍 {damage.location_on_vehicle}
                              </p>
                            )}
                            <p className="text-sm">{damage.description}</p>
                            {damage.repair_cost > 0 && (
                              <p className="text-xs font-medium">
                                Est. Cost: {formatCurrency(damage.repair_cost)}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Reservation selection and notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Related Reservation</Label>
                <Select 
                  value={reservationId || "none"} 
                  onValueChange={(value) => setReservationId(value === "none" ? "" : value)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select reservation (optional)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {vehicleReservations.map((res) => (
                      <SelectItem key={res.id} value={res.id}>
                        {res.reservation_number} - {res.clients?.first_name} {res.clients?.last_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Inspection Notes</Label>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="General notes about the return condition..."
                  className="h-[38px]"
                />
              </div>
            </div>

            <Separator />

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                onClick={submitInspection}
                disabled={createReport.isPending}
              >
                {newDamages.length === 0
                  ? "Complete Inspection (No Damage)"
                  : `Submit ${newDamages.length} Damage Report(s)`}
              </Button>
            </div>
          </TabsContent>

          {/* Add New Damage Tab */}
          <TabsContent value="new" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Report New Damage</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Damage Type *</Label>
                    <Select
                      value={currentDamage.damage_type}
                      onValueChange={(value) =>
                        setCurrentDamage({ ...currentDamage, damage_type: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select type" />
                      </SelectTrigger>
                      <SelectContent>
                        {DAMAGE_TYPES.map((type) => (
                          <SelectItem key={type.value} value={type.value}>
                            {type.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Severity</Label>
                    <Select
                      value={currentDamage.severity}
                      onValueChange={(value) =>
                        setCurrentDamage({
                          ...currentDamage,
                          severity: value as DamageSeverity,
                        })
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
                    <Select
                      value={currentDamage.location_on_vehicle}
                      onValueChange={(value) =>
                        setCurrentDamage({
                          ...currentDamage,
                          location_on_vehicle: value,
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select location" />
                      </SelectTrigger>
                      <SelectContent>
                        {VEHICLE_LOCATIONS.map((loc) => (
                          <SelectItem key={loc} value={loc}>
                            {loc}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Estimated Repair Cost</Label>
                    <Input
                      type="number"
                      value={currentDamage.repair_cost || ""}
                      onChange={(e) =>
                        setCurrentDamage({
                          ...currentDamage,
                          repair_cost: parseFloat(e.target.value) || 0,
                        })
                      }
                      placeholder="0.00"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Description *</Label>
                  <Textarea
                    value={currentDamage.description}
                    onChange={(e) =>
                      setCurrentDamage({
                        ...currentDamage,
                        description: e.target.value,
                      })
                    }
                    placeholder="Describe the damage in detail..."
                  />
                </div>
                <Button onClick={addDamage} className="w-full">
                  <Plus className="mr-2 h-4 w-4" />
                  Add Damage to Inspection
                </Button>
              </CardContent>
            </Card>

            {newDamages.length > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">
                    Added Damages ({newDamages.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {newDamages.map((damage, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between rounded border p-2"
                      >
                        <div className="flex items-center gap-2">
                          <StatusBadge variant={damage.severity}>
                            {damage.severity}
                          </StatusBadge>
                          <span className="capitalize">
                            {damage.damage_type.replace("_", " ")}
                          </span>
                          {damage.location_on_vehicle && (
                            <span className="text-xs text-muted-foreground">
                              - {damage.location_on_vehicle}
                            </span>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeDamage(idx)}
                        >
                          Remove
                        </Button>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Full History Tab */}
          <TabsContent value="history">
            {isLoading ? (
              <div className="flex h-48 items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
              </div>
            ) : damageReports.length === 0 ? (
              <Card>
                <CardContent className="flex h-48 items-center justify-center text-muted-foreground">
                  <div className="text-center">
                    <Check className="mx-auto h-8 w-8 text-green-500 mb-2" />
                    <p>No damage history for this vehicle</p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <ScrollArea className="h-[400px]">
                <div className="space-y-3 pr-4">
                  {damageReports.map((report) => (
                    <Card key={report.id}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-medium capitalize">
                                {report.damage_type.replace("_", " ")}
                              </span>
                              <StatusBadge variant={report.severity}>
                                {report.severity}
                              </StatusBadge>
                              {report.repaired_at && (
                                <StatusBadge variant="completed">Repaired</StatusBadge>
                              )}
                            </div>
                            {report.location_on_vehicle && (
                              <p className="text-sm text-muted-foreground">
                                📍 {report.location_on_vehicle}
                              </p>
                            )}
                            <p className="text-sm">{report.description}</p>
                          </div>
                          <div className="text-right text-sm">
                            <p className="text-muted-foreground">
                              {format(new Date(report.reported_at), "MMM d, yyyy")}
                            </p>
                            {report.repair_cost && (
                              <p className="font-medium">
                                {formatCurrency(report.repair_cost)}
                              </p>
                            )}
                          </div>
                        </div>
                        {report.notes && (
                          <p className="mt-2 text-xs text-muted-foreground border-t pt-2">
                            {report.notes}
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </ScrollArea>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
