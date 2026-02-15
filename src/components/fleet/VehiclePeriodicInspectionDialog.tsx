import { useState, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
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
import { toast } from "sonner";
import {
  VehiclePeriodicInspection,
  useCreateVehiclePeriodicInspection,
  useUpdateVehiclePeriodicInspection,
  uploadPeriodicInspectionDocument,
} from "@/hooks/use-vehicle-periodic-inspections";
import { Upload, File, X } from "lucide-react";

interface VehiclePeriodicInspectionDialogProps {
  vehicleId: string;
  inspection?: VehiclePeriodicInspection | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const RESULT_OPTIONS = [
  { value: "passed", label: "Passed" },
  { value: "failed", label: "Failed" },
  { value: "conditional", label: "Conditional Pass" },
];

export function VehiclePeriodicInspectionDialog({
  vehicleId,
  inspection,
  open,
  onOpenChange,
}: VehiclePeriodicInspectionDialogProps) {
  const { t } = useTranslation();
  const createMutation = useCreateVehiclePeriodicInspection();
  const updateMutation = useUpdateVehiclePeriodicInspection();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const getInitialFormData = () => ({
    inspection_date: inspection?.inspection_date || new Date().toISOString().split("T")[0],
    expiry_date: inspection?.expiry_date || "",
    inspector_name: inspection?.inspector_name || "",
    inspection_station: inspection?.inspection_station || "",
    result: inspection?.result || "passed",
    cost: inspection?.cost?.toString() || "",
    document_url: inspection?.document_url || "",
    notes: inspection?.notes || "",
  });

  const [formData, setFormData] = useState(getInitialFormData);
  const [selectedFile, setSelectedFile] = useState<globalThis.File | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (open) {
      setFormData(getInitialFormData());
      setSelectedFile(null);
    }
  }, [open, inspection]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUploading(true);

    try {
      let documentUrl = formData.document_url;

      if (selectedFile) {
        documentUrl = await uploadPeriodicInspectionDocument(selectedFile, vehicleId);
      }

      const inspectionData = {
        vehicle_id: vehicleId,
        inspection_date: formData.inspection_date,
        expiry_date: formData.expiry_date,
        inspector_name: formData.inspector_name || null,
        inspection_station: formData.inspection_station || null,
        result: formData.result,
        cost: parseFloat(formData.cost) || 0,
        document_url: documentUrl || null,
        notes: formData.notes || null,
      };

      if (inspection) {
        await updateMutation.mutateAsync({ id: inspection.id, ...inspectionData });
        toast.success(t("messages.updateSuccess"));
      } else {
        await createMutation.mutateAsync(inspectionData);
        toast.success(t("messages.saveSuccess"));
      }

      onOpenChange(false);
    } catch (error) {
      toast.error(t("messages.saveFailed"));
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setSelectedFile(file);
  };

  const removeFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const isEditing = !!inspection;
  const isPending = createMutation.isPending || updateMutation.isPending || isUploading;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit Car Inspection" : "Add Car Inspection"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="inspection_date">Inspection Date *</Label>
              <Input
                id="inspection_date"
                type="date"
                value={formData.inspection_date}
                onChange={(e) => setFormData({ ...formData, inspection_date: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="expiry_date">Expiry Date *</Label>
              <Input
                id="expiry_date"
                type="date"
                value={formData.expiry_date}
                onChange={(e) => setFormData({ ...formData, expiry_date: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="result">Result *</Label>
              <Select
                value={formData.result}
                onValueChange={(value) => setFormData({ ...formData, result: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select result" />
                </SelectTrigger>
                <SelectContent>
                  {RESULT_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cost">Cost (€)</Label>
              <Input
                id="cost"
                type="number"
                step="0.01"
                min="0"
                value={formData.cost}
                onChange={(e) => setFormData({ ...formData, cost: e.target.value })}
                placeholder="0.00"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="inspection_station">Inspection Station</Label>
              <Input
                id="inspection_station"
                value={formData.inspection_station}
                onChange={(e) => setFormData({ ...formData, inspection_station: e.target.value })}
                placeholder="e.g., AutoCheck Center"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="inspector_name">Inspector Name</Label>
              <Input
                id="inspector_name"
                value={formData.inspector_name}
                onChange={(e) => setFormData({ ...formData, inspector_name: e.target.value })}
                placeholder="Inspector name"
              />
            </div>
          </div>

          {/* Document Upload */}
          <div className="space-y-2">
            <Label>Inspection Document</Label>
            <div className="border-2 border-dashed rounded-lg p-4">
              {selectedFile ? (
                <div className="flex items-center justify-between bg-muted/50 rounded-lg p-2">
                  <div className="flex items-center gap-2">
                    <File className="h-5 w-5 text-muted-foreground" />
                    <span className="text-sm font-medium">{selectedFile.name}</span>
                  </div>
                  <Button type="button" variant="ghost" size="sm" onClick={removeFile}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : formData.document_url ? (
                <div className="flex items-center justify-between">
                  <a
                    href={formData.document_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-primary hover:underline"
                  >
                    <File className="h-5 w-5" />
                    <span className="text-sm">View current document</span>
                  </a>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setFormData({ ...formData, document_url: "" })}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <div
                  className="flex flex-col items-center justify-center cursor-pointer py-4"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-8 w-8 text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground">Click to upload document</p>
                  <p className="text-xs text-muted-foreground mt-1">PDF, JPG, PNG up to 10MB</p>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                className="hidden"
                onChange={handleFileSelect}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">{t("common.notes")}</Label>
            <Textarea
              id="notes"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Additional notes..."
              rows={2}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? t("common.loading") : t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
