import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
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
import { toast } from "sonner";
import { format, isPast, isFuture, isWithinInterval, addDays } from "date-fns";
import {
  ClipboardCheck,
  Plus,
  Pencil,
  Trash2,
  Calendar,
  DollarSign,
  AlertTriangle,
  Clock,
  ExternalLink,
  FileText,
} from "lucide-react";
import { Vehicle } from "@/hooks/use-vehicles";
import { useCurrency } from "@/hooks/use-currency";
import {
  useVehiclePeriodicInspections,
  useDeleteVehiclePeriodicInspection,
  VehiclePeriodicInspection,
} from "@/hooks/use-vehicle-periodic-inspections";
import { VehiclePeriodicInspectionDialog } from "./VehiclePeriodicInspectionDialog";

interface VehiclePeriodicInspectionTabProps {
  vehicle: Vehicle;
}

export function VehiclePeriodicInspectionTab({ vehicle }: VehiclePeriodicInspectionTabProps) {
  const { t } = useTranslation();
  const { formatBase } = useCurrency();
  const { data: inspections = [], isLoading } = useVehiclePeriodicInspections(vehicle.id);
  const deleteMutation = useDeleteVehiclePeriodicInspection();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingInspection, setEditingInspection] = useState<VehiclePeriodicInspection | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleAdd = () => {
    setEditingInspection(null);
    setDialogOpen(true);
  };

  const handleEdit = (inspection: VehiclePeriodicInspection) => {
    setEditingInspection(inspection);
    setDialogOpen(true);
  };

  const handleDelete = (id: string) => {
    setDeletingId(id);
    setDeleteConfirmOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingId) return;
    try {
      await deleteMutation.mutateAsync(deletingId);
      toast.success(t("messages.deleteSuccess"));
    } catch (error) {
      toast.error(t("messages.deleteFailed"));
    } finally {
      setDeleteConfirmOpen(false);
      setDeletingId(null);
    }
  };

  const getInspectionStatus = (inspection: VehiclePeriodicInspection) => {
    const today = new Date();
    const expiryDate = new Date(inspection.expiry_date);

    if (isPast(expiryDate)) {
      return { label: "Expired", variant: "destructive" as const };
    }

    const thirtyDaysFromNow = addDays(today, 30);
    if (isWithinInterval(expiryDate, { start: today, end: thirtyDaysFromNow })) {
      return { label: "Expiring Soon", variant: "outline" as const };
    }

    return { label: "Valid", variant: "default" as const };
  };

  const getResultBadge = (result: string) => {
    switch (result) {
      case "passed":
        return { label: "Passed", variant: "default" as const };
      case "failed":
        return { label: "Failed", variant: "destructive" as const };
      case "conditional":
        return { label: "Conditional", variant: "outline" as const };
      default:
        return { label: result, variant: "secondary" as const };
    }
  };

  const latestInspection = inspections[0];
  const totalCost = inspections.reduce((sum, i) => sum + (i.cost || 0), 0);

  if (isLoading) {
    return (
      <div className="flex h-48 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
      </div>
    );
  }

  return (
    <ScrollArea className="h-[60vh] pr-4">
      <div className="space-y-4">
        {/* Summary Card */}
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4" />
              Car Inspection Overview
            </CardTitle>
            <Button size="sm" onClick={handleAdd}>
              <Plus className="h-4 w-4 mr-1" />
              Add Inspection
            </Button>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-4">
              <div className="text-center p-3 rounded-lg bg-muted/50">
                <p className="text-2xl font-bold">{inspections.length}</p>
                <p className="text-xs text-muted-foreground">Inspections</p>
              </div>
              <div className="text-center p-3 rounded-lg bg-muted/50">
                <p className="text-2xl font-bold">{formatBase(totalCost)}</p>
                <p className="text-xs text-muted-foreground">Total Cost</p>
              </div>
              <div className="text-center p-3 rounded-lg bg-muted/50">
                {latestInspection ? (
                  (() => {
                    const status = getInspectionStatus(latestInspection);
                    if (status.label === "Expired") {
                      return (
                        <>
                          <div className="flex items-center justify-center gap-1 text-destructive">
                            <AlertTriangle className="h-4 w-4" />
                            <span className="text-sm font-medium">Expired</span>
                          </div>
                          <p className="text-xs text-muted-foreground">Needs Renewal</p>
                        </>
                      );
                    }
                    if (status.label === "Expiring Soon") {
                      const days = Math.ceil(
                        (new Date(latestInspection.expiry_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
                      );
                      return (
                        <>
                          <div className="flex items-center justify-center gap-1 text-amber-600">
                            <Clock className="h-4 w-4" />
                            <span className="text-sm font-medium">{days}d</span>
                          </div>
                          <p className="text-xs text-muted-foreground">Until Expiry</p>
                        </>
                      );
                    }
                    return (
                      <>
                        <p className="text-sm font-medium text-primary">
                          {format(new Date(latestInspection.expiry_date), "MMM yyyy")}
                        </p>
                        <p className="text-xs text-muted-foreground">Valid Until</p>
                      </>
                    );
                  })()
                ) : (
                  <>
                    <div className="flex items-center justify-center gap-1 text-destructive">
                      <AlertTriangle className="h-4 w-4" />
                      <span className="text-sm font-medium">None</span>
                    </div>
                    <p className="text-xs text-muted-foreground">No Inspections</p>
                  </>
                )}
              </div>
            </div>

            {/* Expiry Warning */}
            {latestInspection && (() => {
              const status = getInspectionStatus(latestInspection);
              if (status.label === "Expired" || status.label === "Expiring Soon") {
                return (
                  <div className={`mt-4 p-3 rounded-lg ${status.label === "Expired" ? 'bg-destructive/10 border border-destructive/20' : 'bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800'}`}>
                    <div className="flex items-center gap-2">
                      <AlertTriangle className={`h-4 w-4 ${status.label === "Expired" ? 'text-destructive' : 'text-amber-600'}`} />
                      <span className={`text-sm font-medium ${status.label === "Expired" ? 'text-destructive' : 'text-amber-600'}`}>
                        {status.label === "Expired" ? "Car inspection has expired!" : "Car inspection expiring soon"}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                      {status.label === "Expired" ? "Expired on " : "Expires on "}
                      {format(new Date(latestInspection.expiry_date), "MMMM d, yyyy")}
                    </p>
                  </div>
                );
              }
              return null;
            })()}
          </CardContent>
        </Card>

        {/* Inspections List */}
        {inspections.length === 0 ? (
          <Card>
            <CardContent className="flex h-48 items-center justify-center text-muted-foreground">
              <div className="text-center">
                <ClipboardCheck className="mx-auto h-12 w-12 mb-2 opacity-50" />
                <p>No car inspections recorded</p>
                <Button variant="link" onClick={handleAdd}>
                  Add your first inspection
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {inspections.map((inspection) => {
              const status = getInspectionStatus(inspection);
              const resultBadge = getResultBadge(inspection.result);
              return (
                <Card key={inspection.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between">
                      <div className="space-y-2 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">
                            {format(new Date(inspection.inspection_date), "MMM d, yyyy")}
                          </span>
                          <Badge variant={status.variant}>{status.label}</Badge>
                          <Badge variant={resultBadge.variant}>{resultBadge.label}</Badge>
                        </div>

                        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Calendar className="h-3.5 w-3.5" />
                            <span>
                              Valid until {format(new Date(inspection.expiry_date), "MMM d, yyyy")}
                            </span>
                          </div>
                          {inspection.cost > 0 && (
                            <div className="flex items-center gap-2 text-muted-foreground">
                              <DollarSign className="h-3.5 w-3.5" />
                              <span>{formatBase(inspection.cost)}</span>
                            </div>
                          )}
                          {inspection.inspection_station && (
                            <div className="flex items-center gap-2 text-muted-foreground">
                              <FileText className="h-3.5 w-3.5" />
                              <span>{inspection.inspection_station}</span>
                            </div>
                          )}
                          {inspection.document_url && (
                            <a
                              href={inspection.document_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-2 text-primary hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>View Document</span>
                            </a>
                          )}
                        </div>

                        {inspection.notes && (
                          <p className="text-sm text-muted-foreground italic">
                            {inspection.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => handleEdit(inspection)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(inspection.id)}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Dialog */}
      <VehiclePeriodicInspectionDialog
        vehicleId={vehicle.id}
        inspection={editingInspection}
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditingInspection(null);
        }}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("messages.confirmDelete")}</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the
              car inspection record.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ScrollArea>
  );
}
