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
  Shield,
  Plus,
  Pencil,
  Trash2,
  FileText,
  ExternalLink,
  Calendar,
  DollarSign,
  AlertTriangle,
} from "lucide-react";
import { Vehicle } from "@/hooks/use-vehicles";
import { useCurrency } from "@/hooks/use-currency";
import {
  useVehicleInsurance,
  useDeleteVehicleInsurance,
  VehicleInsurance,
} from "@/hooks/use-vehicle-insurance";
import { VehicleInsuranceDialog } from "./VehicleInsuranceDialog";

interface VehicleInsuranceTabProps {
  vehicle: Vehicle;
}

export function VehicleInsuranceTab({ vehicle }: VehicleInsuranceTabProps) {
  const { t } = useTranslation();
  const { formatBase } = useCurrency();
  const { data: insurances = [], isLoading } = useVehicleInsurance(vehicle.id);
  const deleteMutation = useDeleteVehicleInsurance();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingInsurance, setEditingInsurance] = useState<VehicleInsurance | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleAdd = () => {
    setEditingInsurance(null);
    setDialogOpen(true);
  };

  const handleEdit = (insurance: VehicleInsurance) => {
    setEditingInsurance(insurance);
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

  const getInsuranceStatus = (insurance: VehicleInsurance) => {
    const today = new Date();
    const endDate = new Date(insurance.end_date);
    const startDate = new Date(insurance.start_date);

    if (isPast(endDate)) {
      return { label: "Expired", variant: "destructive" as const };
    }

    if (isFuture(startDate)) {
      return { label: "Upcoming", variant: "secondary" as const };
    }

    // Check if expiring within 30 days
    const thirtyDaysFromNow = addDays(today, 30);
    if (isWithinInterval(endDate, { start: today, end: thirtyDaysFromNow })) {
      return { label: "Expiring Soon", variant: "outline" as const };
    }

    return { label: "Active", variant: "default" as const };
  };

  const activeInsurance = insurances.find((i) => {
    const today = new Date();
    const startDate = new Date(i.start_date);
    const endDate = new Date(i.end_date);
    return isWithinInterval(today, { start: startDate, end: endDate });
  });

  const totalPremiums = insurances.reduce((sum, i) => sum + (i.premium_amount || 0), 0);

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
              <Shield className="h-4 w-4" />
              Insurance Overview
            </CardTitle>
            <Button size="sm" onClick={handleAdd}>
              <Plus className="h-4 w-4 mr-1" />
              Add Policy
            </Button>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="text-center p-3 rounded-lg bg-muted/50">
                <p className="text-2xl font-bold">{insurances.length}</p>
                <p className="text-xs text-muted-foreground">Total Policies</p>
              </div>
              <div className="text-center p-3 rounded-lg bg-muted/50">
                <p className="text-2xl font-bold">
                  {formatBase(totalPremiums)}
                </p>
                <p className="text-xs text-muted-foreground">Total Premiums</p>
              </div>
              <div className="text-center p-3 rounded-lg bg-muted/50">
                {activeInsurance ? (
                  <>
                    <p className="text-sm font-medium text-primary">
                      {activeInsurance.provider}
                    </p>
                    <p className="text-xs text-muted-foreground">Active Policy</p>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-center gap-1 text-destructive">
                      <AlertTriangle className="h-4 w-4" />
                      <span className="text-sm font-medium">None</span>
                    </div>
                    <p className="text-xs text-muted-foreground">No Active Policy</p>
                  </>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Insurance Policies List */}
        {insurances.length === 0 ? (
          <Card>
            <CardContent className="flex h-48 items-center justify-center text-muted-foreground">
              <div className="text-center">
                <Shield className="mx-auto h-12 w-12 mb-2 opacity-50" />
                <p>No insurance policies found</p>
                <Button variant="link" onClick={handleAdd}>
                  Add your first policy
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {insurances.map((insurance) => {
              const status = getInsuranceStatus(insurance);
              return (
                <Card key={insurance.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between">
                      <div className="space-y-2 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{insurance.provider}</span>
                          <Badge variant={status.variant}>{status.label}</Badge>
                          {insurance.coverage_type && (
                            <Badge variant="outline" className="capitalize">
                              {insurance.coverage_type.replace("_", " ")}
                            </Badge>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <FileText className="h-3.5 w-3.5" />
                            <span>Policy: {insurance.policy_number}</span>
                          </div>
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <DollarSign className="h-3.5 w-3.5" />
                            <span>Premium: {formatBase(insurance.premium_amount)}</span>
                          </div>
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Calendar className="h-3.5 w-3.5" />
                            <span>
                              {format(new Date(insurance.start_date), "MMM d, yyyy")} -{" "}
                              {format(new Date(insurance.end_date), "MMM d, yyyy")}
                            </span>
                          </div>
                          {insurance.document_url && (
                            <a
                              href={insurance.document_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-2 text-primary hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>View Document</span>
                            </a>
                          )}
                        </div>

                        {insurance.notes && (
                          <p className="text-sm text-muted-foreground italic">
                            {insurance.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleEdit(insurance)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(insurance.id)}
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

      {/* Insurance Dialog */}
      <VehicleInsuranceDialog
        vehicleId={vehicle.id}
        insurance={editingInsurance}
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditingInsurance(null);
        }}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("messages.confirmDelete")}</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the
              insurance policy record.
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
