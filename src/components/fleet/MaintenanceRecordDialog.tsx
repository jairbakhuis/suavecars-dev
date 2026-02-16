import { useState, useRef, useEffect } from "react";
import { Vehicle, useUpdateVehicle } from "@/hooks/use-vehicles";
import { useVehicleDamageReports, useUpdateDamageReport } from "@/hooks/use-damage-reports";
import { useCreateMaintenance, useUpdateMaintenance, MaintenanceType, VehicleMaintenance } from "@/hooks/use-maintenance";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Wrench, Upload, X, FileText, Loader2, Pencil } from "lucide-react";
import { format } from "date-fns";

interface MaintenanceRecordDialogProps {
  vehicle: Vehicle;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editRecord?: VehicleMaintenance | null;
}

export function MaintenanceRecordDialog({
  vehicle,
  open,
  onOpenChange,
  editRecord,
}: MaintenanceRecordDialogProps) {
  const createMaintenance = useCreateMaintenance();
  const updateMaintenance = useUpdateMaintenance();
  const updateVehicle = useUpdateVehicle();
  const updateDamageReport = useUpdateDamageReport();
  const { data: damageReports = [] } = useVehicleDamageReports(vehicle.id);

  const unrepairedDamages = damageReports.filter((d) => !d.repaired_at);
  const isEditing = !!editRecord;

  const [form, setForm] = useState({
    maintenance_type: "preventive" as MaintenanceType,
    description: "",
    cost: 0,
    mileage_at_service: vehicle.mileage || 0,
    service_date: format(new Date(), "yyyy-MM-dd"),
    service_provider: "",
    damage_report_id: "",
    notes: "",
  });

  // Initialize form when editing
  useEffect(() => {
    if (editRecord && open) {
      setForm({
        maintenance_type: editRecord.maintenance_type,
        description: editRecord.description,
        cost: editRecord.cost,
        mileage_at_service: editRecord.mileage_at_service,
        service_date: editRecord.service_date,
        service_provider: editRecord.service_provider || "",
        damage_report_id: editRecord.damage_report_id || "",
        notes: editRecord.notes || "",
      });
      setExistingDocuments(editRecord.documents || []);
    } else if (!editRecord && open) {
      resetForm();
    }
  }, [editRecord, open]);

  const [setVehicleToMaintenance, setSetVehicleToMaintenance] = useState(true);
  const [returnToAvailable, setReturnToAvailable] = useState(true);
  const [updateLastMaintenanceKm, setUpdateLastMaintenanceKm] = useState(true);
  const [documents, setDocuments] = useState<File[]>([]);
  const [existingDocuments, setExistingDocuments] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const validFiles = files.filter((file) => {
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`${file.name} is too large (max 10MB)`);
        return false;
      }
      return true;
    });
    setDocuments((prev) => [...prev, ...validFiles]);
  };

  const removeDocument = (index: number) => {
    setDocuments((prev) => prev.filter((_, i) => i !== index));
  };

  const removeExistingDocument = (index: number) => {
    setExistingDocuments((prev) => prev.filter((_, i) => i !== index));
  };

  const uploadDocuments = async (): Promise<string[]> => {
    const urls: string[] = [];
    
    for (const file of documents) {
      const fileExt = file.name.split(".").pop();
      const fileName = `${vehicle.id}/${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
      
      const { error: uploadError } = await supabase.storage
        .from("maintenance-documents")
        .upload(fileName, file);
      
      if (uploadError) {
        console.error("Upload error:", uploadError);
        continue;
      }
      
      const { data: { publicUrl } } = supabase.storage
        .from("maintenance-documents")
        .getPublicUrl(fileName);
      
      urls.push(publicUrl);
    }
    
    return urls;
  };

  const handleSubmit = async () => {
    if (!form.description) {
      toast.error("Please enter a description");
      return;
    }

    if (form.cost < 0) {
      toast.error("Cost cannot be negative");
      return;
    }

    if (form.maintenance_type === "damage_repair" && !form.damage_report_id && !isEditing) {
      toast.error("Please select a damage report to link");
      return;
    }

    setUploading(true);

    try {
      // Upload new documents
      const newDocumentUrls = await uploadDocuments();
      const allDocuments = [...existingDocuments, ...newDocumentUrls];

      if (isEditing && editRecord) {
        // Update existing record
        await updateMaintenance.mutateAsync({
          id: editRecord.id,
          maintenance_type: form.maintenance_type,
          description: form.description,
          cost: form.cost,
          mileage_at_service: form.mileage_at_service,
          service_date: form.service_date,
          service_provider: form.service_provider || null,
          documents: allDocuments,
          notes: form.notes || null,
        });

        toast.success("Maintenance record updated successfully");
      } else {
        // Create new maintenance record
        await createMaintenance.mutateAsync({
          vehicle_id: vehicle.id,
          maintenance_type: form.maintenance_type,
          description: form.description,
          cost: form.cost,
          mileage_at_service: form.mileage_at_service,
          service_date: form.service_date,
          service_provider: form.service_provider || null,
          documents: allDocuments,
          damage_report_id: form.damage_report_id || null,
          notes: form.notes || null,
        });

        // Update vehicle status and last_maintenance_km if applicable
        const vehicleUpdates: Partial<Vehicle> & { id: string } = { id: vehicle.id };
        
        if (returnToAvailable && vehicle.status === "maintenance") {
          vehicleUpdates.status = "available";
        } else if (setVehicleToMaintenance && vehicle.status !== "maintenance") {
          vehicleUpdates.status = "maintenance";
        }

        if (updateLastMaintenanceKm && form.maintenance_type === "preventive") {
          vehicleUpdates.last_maintenance_km = form.mileage_at_service;
        }

        // Update mileage if it's higher than current
        if (form.mileage_at_service > (vehicle.mileage || 0)) {
          vehicleUpdates.mileage = form.mileage_at_service;
        }

        if (Object.keys(vehicleUpdates).length > 1) {
          await updateVehicle.mutateAsync(vehicleUpdates);
        }

        // If damage repair, mark damage as repaired
        if (form.maintenance_type === "damage_repair" && form.damage_report_id) {
          await updateDamageReport.mutateAsync({
            id: form.damage_report_id,
            repaired_at: new Date().toISOString(),
            repair_cost: form.cost,
          });
        }

        toast.success("Maintenance record created successfully");
      }

      onOpenChange(false);
      resetForm();
    } catch (error) {
      console.error("Error saving maintenance record:", error);
      toast.error(isEditing ? "Failed to update maintenance record" : "Failed to create maintenance record");
    } finally {
      setUploading(false);
    }
  };

  const resetForm = () => {
    setForm({
      maintenance_type: "preventive",
      description: "",
      cost: 0,
      mileage_at_service: vehicle.mileage || 0,
      service_date: format(new Date(), "yyyy-MM-dd"),
      service_provider: "",
      damage_report_id: "",
      notes: "",
    });
    setDocuments([]);
    setExistingDocuments([]);
    setSetVehicleToMaintenance(true);
    setReturnToAvailable(true);
    setUpdateLastMaintenanceKm(true);
  };

  const vehicleName = vehicle.car_models
    ? `${vehicle.car_models.brand} ${vehicle.car_models.model}`
    : "Unknown";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isEditing ? <Pencil className="h-5 w-5" /> : <Wrench className="h-5 w-5" />}
            {isEditing ? "Edit Maintenance Record" : "Record Maintenance"} - {vehicleName} ({vehicle.license_plate})
          </DialogTitle>
        </DialogHeader>

        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Maintenance Type *</Label>
              <Select
                value={form.maintenance_type}
                onValueChange={(value: MaintenanceType) =>
                  setForm({ ...form, maintenance_type: value, damage_report_id: "" })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="preventive">Preventive Service</SelectItem>
                  <SelectItem value="repair">Repair</SelectItem>
                  <SelectItem value="damage_repair">Damage Repair</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Service Date</Label>
              <Input
                type="date"
                value={form.service_date}
                onChange={(e) => setForm({ ...form, service_date: e.target.value })}
              />
            </div>
          </div>

          {form.maintenance_type === "damage_repair" && (
            <div className="space-y-2">
              <Label>Link to Damage Report *</Label>
              <Select
                value={form.damage_report_id}
                onValueChange={(value) => setForm({ ...form, damage_report_id: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a damage report" />
                </SelectTrigger>
                <SelectContent>
                  {unrepairedDamages.length === 0 ? (
                    <SelectItem value="" disabled>
                      No unrepaired damages found
                    </SelectItem>
                  ) : (
                    unrepairedDamages.map((damage) => (
                      <SelectItem key={damage.id} value={damage.id}>
                        {damage.damage_type.replace("_", " ")} - {damage.severity} (
                        {format(new Date(damage.reported_at), "MMM d, yyyy")})
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2">
            <Label>Description *</Label>
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe the work performed..."
              rows={3}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>Cost ($)</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.cost}
                onChange={(e) =>
                  setForm({ ...form, cost: parseFloat(e.target.value) || 0 })
                }
              />
            </div>

            <div className="space-y-2">
              <Label>Mileage at Service</Label>
              <Input
                type="number"
                min="0"
                value={form.mileage_at_service}
                onChange={(e) =>
                  setForm({ ...form, mileage_at_service: parseInt(e.target.value) || 0 })
                }
              />
            </div>

            <div className="space-y-2">
              <Label>Service Provider</Label>
              <Input
                value={form.service_provider}
                onChange={(e) => setForm({ ...form, service_provider: e.target.value })}
                placeholder="Garage name"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Additional Notes</Label>
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Any additional notes..."
              rows={2}
            />
          </div>

          {/* Document Upload */}
          <div className="space-y-2">
            <Label>Documents (Invoices, Receipts)</Label>
            <div className="border-2 border-dashed rounded-lg p-4">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={handleFileSelect}
                className="hidden"
                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                className="w-full"
              >
                <Upload className="mr-2 h-4 w-4" />
                Upload Documents
              </Button>
              
              {/* Existing documents (when editing) */}
              {existingDocuments.length > 0 && (
                <div className="mt-3 space-y-2">
                  <p className="text-xs text-muted-foreground">Existing documents:</p>
                  {existingDocuments.map((url, index) => (
                    <div
                      key={`existing-${index}`}
                      className="flex items-center justify-between rounded-lg bg-muted p-2"
                    >
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 text-primary hover:underline"
                      >
                        <FileText className="h-4 w-4" />
                        <span className="text-sm truncate max-w-[300px]">
                          Document {index + 1}
                        </span>
                      </a>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeExistingDocument(index)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              
              {/* New documents being uploaded */}
              {documents.length > 0 && (
                <div className="mt-3 space-y-2">
                  {existingDocuments.length > 0 && (
                    <p className="text-xs text-muted-foreground">New documents:</p>
                  )}
                  {documents.map((file, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between rounded-lg bg-muted p-2"
                    >
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4" />
                        <span className="text-sm truncate max-w-[300px]">
                          {file.name}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          ({(file.size / 1024).toFixed(1)} KB)
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeDocument(index)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Vehicle Status Options - Only show for new records */}
          {!isEditing && (
            <div className="space-y-4 rounded-lg border p-4">
              <h4 className="font-medium">Vehicle Status Options</h4>
              
              {vehicle.status !== "maintenance" ? (
                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="set-maintenance">Set vehicle to maintenance status</Label>
                    <p className="text-sm text-muted-foreground">
                      Vehicle will be unavailable for rental
                    </p>
                  </div>
                  <Switch
                    id="set-maintenance"
                    checked={setVehicleToMaintenance}
                    onCheckedChange={setSetVehicleToMaintenance}
                  />
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="return-available">Return vehicle to available</Label>
                    <p className="text-sm text-muted-foreground">
                      Vehicle will be available for rental again
                    </p>
                  </div>
                  <Switch
                    id="return-available"
                    checked={returnToAvailable}
                    onCheckedChange={setReturnToAvailable}
                  />
                </div>
              )}

              {form.maintenance_type === "preventive" && (
                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="update-km">Update last maintenance kilometer</Label>
                    <p className="text-sm text-muted-foreground">
                      Reset the maintenance interval counter
                    </p>
                  </div>
                  <Switch
                    id="update-km"
                    checked={updateLastMaintenanceKm}
                    onCheckedChange={setUpdateLastMaintenanceKm}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={uploading || createMaintenance.isPending || updateMaintenance.isPending}>
            {uploading || createMaintenance.isPending || updateMaintenance.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                {isEditing ? <Pencil className="mr-2 h-4 w-4" /> : <Wrench className="mr-2 h-4 w-4" />}
                {isEditing ? "Update Record" : "Save Maintenance Record"}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
