import { useState, useEffect } from "react";
import { DamageReport, DamageSeverity, useUpdateDamageReport, useDeleteDamageReport } from "@/hooks/use-damage-reports";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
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
import { StatusBadge } from "@/components/ui/status-badge";
import { toast } from "sonner";
import { format } from "date-fns";
import { Pencil, Wrench, Loader2 } from "lucide-react";

interface DamageReportEditDialogProps {
  damage: DamageReport | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "edit" | "repair";
}

const DAMAGE_TYPES = [
  { value: "scratch", label: "Scratch" },
  { value: "dent", label: "Dent" },
  { value: "crack", label: "Crack" },
  { value: "chip", label: "Chip" },
  { value: "tear", label: "Tear" },
  { value: "stain", label: "Stain" },
  { value: "missing_part", label: "Missing Part" },
  { value: "mechanical", label: "Mechanical" },
  { value: "electrical", label: "Electrical" },
  { value: "other", label: "Other" },
];

const SEVERITY_OPTIONS: { value: DamageSeverity; label: string }[] = [
  { value: "minor", label: "Minor" },
  { value: "moderate", label: "Moderate" },
  { value: "severe", label: "Severe" },
];

export function DamageReportEditDialog({
  damage,
  open,
  onOpenChange,
  mode,
}: DamageReportEditDialogProps) {
  const updateMutation = useUpdateDamageReport();
  const deleteMutation = useDeleteDamageReport();
  
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // Edit mode state
  const [damageType, setDamageType] = useState("");
  const [severity, setSeverity] = useState<DamageSeverity>("minor");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [estimatedCost, setEstimatedCost] = useState("");
  const [notes, setNotes] = useState("");

  // Repair mode state
  const [repairCost, setRepairCost] = useState("");
  const [repairNotes, setRepairNotes] = useState("");

  // Initialize form values when damage changes
  useEffect(() => {
    if (damage) {
      setDamageType(damage.damage_type);
      setSeverity(damage.severity);
      setLocation(damage.location_on_vehicle || "");
      setDescription(damage.description);
      setEstimatedCost(damage.repair_cost?.toString() || "");
      setNotes(damage.notes || "");
      // For repair mode, pre-fill with estimated cost
      setRepairCost(damage.repair_cost?.toString() || "");
      setRepairNotes("");
    }
  }, [damage]);

  const handleSaveEdit = async () => {
    if (!damage) return;

    try {
      await updateMutation.mutateAsync({
        id: damage.id,
        damage_type: damageType,
        severity,
        location_on_vehicle: location || null,
        description,
        repair_cost: estimatedCost ? parseFloat(estimatedCost) : null,
        notes: notes || null,
      });
      toast.success("Damage report updated successfully");
      onOpenChange(false);
    } catch (error) {
      toast.error("Failed to update damage report");
    }
  };

  const handleMarkRepaired = async () => {
    if (!damage) return;

    try {
      await updateMutation.mutateAsync({
        id: damage.id,
        repaired_at: new Date().toISOString(),
        repair_cost: repairCost ? parseFloat(repairCost) : null,
        notes: repairNotes ? `${damage.notes || ""}\n\nRepair notes: ${repairNotes}`.trim() : damage.notes,
      });
      toast.success("Damage marked as repaired");
      onOpenChange(false);
    } catch (error) {
      toast.error("Failed to mark damage as repaired");
    }
  };

  const handleDelete = async () => {
    if (!damage) return;

    try {
      await deleteMutation.mutateAsync(damage.id);
      toast.success("Damage report deleted");
      setDeleteConfirmOpen(false);
      onOpenChange(false);
    } catch (error) {
      toast.error("Failed to delete damage report");
    }
  };

  if (!damage) return null;

  const isLoading = updateMutation.isPending || deleteMutation.isPending;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {mode === "edit" ? (
                <>
                  <Pencil className="h-5 w-5" />
                  Edit Damage Report
                </>
              ) : (
                <>
                  <Wrench className="h-5 w-5" />
                  Mark as Repaired
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {mode === "edit"
                ? "Update the damage report details below."
                : "Enter the actual repair cost to mark this damage as repaired."}
            </DialogDescription>
          </DialogHeader>

          {mode === "edit" ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="damageType">Damage Type</Label>
                <Select value={damageType} onValueChange={setDamageType}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select damage type" />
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
                <Label htmlFor="severity">Severity</Label>
                <Select value={severity} onValueChange={(v) => setSeverity(v as DamageSeverity)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select severity" />
                  </SelectTrigger>
                  <SelectContent>
                    {SEVERITY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="location">Location on Vehicle</Label>
                <Input
                  id="location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., Front bumper, Driver side door"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the damage..."
                  rows={3}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="estimatedCost">Estimated Repair Cost ($)</Label>
                <Input
                  id="estimatedCost"
                  type="number"
                  min="0"
                  step="0.01"
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                  placeholder="0.00"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="notes">Notes</Label>
                <Textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Additional notes..."
                  rows={2}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Damage Summary */}
              <div className="rounded-lg border p-4 space-y-2 bg-muted/50">
                <div className="flex items-center justify-between">
                  <span className="font-medium capitalize">
                    {damage.damage_type.replace("_", " ")}
                  </span>
                  <StatusBadge variant={damage.severity}>
                    {damage.severity}
                  </StatusBadge>
                </div>
                {damage.location_on_vehicle && (
                  <p className="text-sm text-muted-foreground">
                    📍 {damage.location_on_vehicle}
                  </p>
                )}
                <p className="text-sm">{damage.description}</p>
                <div className="flex justify-between text-xs text-muted-foreground pt-2 border-t">
                  <span>Reported: {format(new Date(damage.reported_at), "MMM d, yyyy")}</span>
                  {damage.repair_cost && (
                    <span>Estimated: ${damage.repair_cost}</span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="repairCost">Actual Repair Cost ($)</Label>
                <Input
                  id="repairCost"
                  type="number"
                  min="0"
                  step="0.01"
                  value={repairCost}
                  onChange={(e) => setRepairCost(e.target.value)}
                  placeholder="0.00"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="repairNotes">Repair Notes (optional)</Label>
                <Textarea
                  id="repairNotes"
                  value={repairNotes}
                  onChange={(e) => setRepairNotes(e.target.value)}
                  placeholder="Notes about the repair..."
                  rows={2}
                />
              </div>
            </div>
          )}

          <DialogFooter className="flex gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button
              onClick={mode === "edit" ? handleSaveEdit : handleMarkRepaired}
              disabled={isLoading || (mode === "edit" && (!damageType || !description))}
            >
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {mode === "edit" ? "Save Changes" : "Mark as Repaired"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Damage Report?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this damage report. This action cannot be undone.
              If the damage was repaired, consider marking it as repaired instead to preserve the history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function useDamageEditDialog() {
  const [editingDamage, setEditingDamage] = useState<DamageReport | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"edit" | "repair">("edit");
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingDamage, setDeletingDamage] = useState<DamageReport | null>(null);
  
  const deleteMutation = useDeleteDamageReport();

  const openEdit = (damage: DamageReport) => {
    setEditingDamage(damage);
    setDialogMode("edit");
    setDialogOpen(true);
  };

  const openRepair = (damage: DamageReport) => {
    setEditingDamage(damage);
    setDialogMode("repair");
    setDialogOpen(true);
  };

  const openDelete = (damage: DamageReport) => {
    setDeletingDamage(damage);
    setDeleteConfirmOpen(true);
  };

  const handleDelete = async () => {
    if (!deletingDamage) return;
    try {
      await deleteMutation.mutateAsync(deletingDamage.id);
      toast.success("Damage report deleted");
      setDeleteConfirmOpen(false);
      setDeletingDamage(null);
    } catch (error) {
      toast.error("Failed to delete damage report");
    }
  };

  const DeleteConfirmDialog = () => (
    <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete Damage Report?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently delete this damage report. This action cannot be undone.
            If the damage was repaired, consider marking it as repaired instead to preserve the history.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleDelete}
            disabled={deleteMutation.isPending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {deleteMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return {
    editingDamage,
    dialogOpen,
    setDialogOpen,
    dialogMode,
    openEdit,
    openRepair,
    openDelete,
    DeleteConfirmDialog,
    isDeleting: deleteMutation.isPending,
  };
}
