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
import { format, isPast, addDays, isWithinInterval } from "date-fns";
import {
  Receipt,
  Plus,
  Pencil,
  Trash2,
  Calendar,
  DollarSign,
  AlertTriangle,
  Clock,
} from "lucide-react";
import { Vehicle } from "@/hooks/use-vehicles";
import { useCurrency } from "@/hooks/use-currency";
import {
  useVehicleRoadTax,
  useDeleteVehicleRoadTax,
  VehicleRoadTax,
  getRoadTaxRenewalStatus,
} from "@/hooks/use-vehicle-road-tax";
import { VehicleRoadTaxDialog } from "./VehicleRoadTaxDialog";

interface VehicleRoadTaxTabProps {
  vehicle: Vehicle;
}

export function VehicleRoadTaxTab({ vehicle }: VehicleRoadTaxTabProps) {
  const { t } = useTranslation();
  const { formatBase } = useCurrency();
  const { data: roadTaxPayments = [], isLoading } = useVehicleRoadTax(vehicle.id);
  const deleteMutation = useDeleteVehicleRoadTax();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRoadTax, setEditingRoadTax] = useState<VehicleRoadTax | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleAdd = () => {
    setEditingRoadTax(null);
    setDialogOpen(true);
  };

  const handleEdit = (roadTax: VehicleRoadTax) => {
    setEditingRoadTax(roadTax);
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

  const getRoadTaxStatus = (roadTax: VehicleRoadTax) => {
    const today = new Date();
    const periodEnd = new Date(roadTax.period_end);
    const periodStart = new Date(roadTax.period_start);

    if (isPast(periodEnd)) {
      return { label: "Expired", variant: "destructive" as const };
    }

    // Check if expiring within 30 days
    const thirtyDaysFromNow = addDays(today, 30);
    if (isWithinInterval(periodEnd, { start: today, end: thirtyDaysFromNow })) {
      return { label: "Expiring Soon", variant: "outline" as const };
    }

    if (isWithinInterval(today, { start: periodStart, end: periodEnd })) {
      return { label: "Active", variant: "default" as const };
    }

    return { label: "Upcoming", variant: "secondary" as const };
  };

  // Get the latest road tax payment
  const latestRoadTax = roadTaxPayments[0];
  const renewalStatus = getRoadTaxRenewalStatus(latestRoadTax);
  const totalPaid = roadTaxPayments.reduce((sum, rt) => sum + (rt.amount || 0), 0);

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
              <Receipt className="h-4 w-4" />
              Road Tax Overview
            </CardTitle>
            <Button size="sm" onClick={handleAdd}>
              <Plus className="h-4 w-4 mr-1" />
              Add Payment
            </Button>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="text-center p-3 rounded-lg bg-muted/50">
                <p className="text-2xl font-bold">{roadTaxPayments.length}</p>
                <p className="text-xs text-muted-foreground">Payments</p>
              </div>
              <div className="text-center p-3 rounded-lg bg-muted/50">
                <p className="text-2xl font-bold">{formatBase(totalPaid)}</p>
                <p className="text-xs text-muted-foreground">Total Paid</p>
              </div>
              <div className="text-center p-3 rounded-lg bg-muted/50">
                {latestRoadTax ? (
                  renewalStatus.needsRenewal ? (
                    <>
                      <div className="flex items-center justify-center gap-1 text-destructive">
                        <AlertTriangle className="h-4 w-4" />
                        <span className="text-sm font-medium">Expired</span>
                      </div>
                      <p className="text-xs text-muted-foreground">Needs Renewal</p>
                    </>
                  ) : renewalStatus.renewalDueSoon ? (
                    <>
                      <div className="flex items-center justify-center gap-1 text-amber-600">
                        <Clock className="h-4 w-4" />
                        <span className="text-sm font-medium">{renewalStatus.daysUntilRenewal}d</span>
                      </div>
                      <p className="text-xs text-muted-foreground">Until Renewal</p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-medium text-primary">
                        {format(new Date(latestRoadTax.period_end), "MMM yyyy")}
                      </p>
                      <p className="text-xs text-muted-foreground">Valid Until</p>
                    </>
                  )
                ) : (
                  <>
                    <div className="flex items-center justify-center gap-1 text-destructive">
                      <AlertTriangle className="h-4 w-4" />
                      <span className="text-sm font-medium">None</span>
                    </div>
                    <p className="text-xs text-muted-foreground">No Payments</p>
                  </>
                )}
              </div>
            </div>

            {/* Renewal Reminder */}
            {latestRoadTax && renewalStatus.nextPeriodStart && (renewalStatus.needsRenewal || renewalStatus.renewalDueSoon) && (
              <div className={`mt-4 p-3 rounded-lg ${renewalStatus.needsRenewal ? 'bg-destructive/10 border border-destructive/20' : 'bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800'}`}>
                <div className="flex items-center gap-2">
                  <AlertTriangle className={`h-4 w-4 ${renewalStatus.needsRenewal ? 'text-destructive' : 'text-amber-600'}`} />
                  <span className={`text-sm font-medium ${renewalStatus.needsRenewal ? 'text-destructive' : 'text-amber-600'}`}>
                    {renewalStatus.needsRenewal ? "Road tax has expired!" : "Road tax expiring soon"}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  Next period starts {format(renewalStatus.nextPeriodStart, "MMMM d, yyyy")}
                  {" "}({latestRoadTax.period_type === "half_year" ? "Jul 1" : "Jan 1"})
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Road Tax Payments List */}
        {roadTaxPayments.length === 0 ? (
          <Card>
            <CardContent className="flex h-48 items-center justify-center text-muted-foreground">
              <div className="text-center">
                <Receipt className="mx-auto h-12 w-12 mb-2 opacity-50" />
                <p>No road tax payments recorded</p>
                <Button variant="link" onClick={handleAdd}>
                  Add your first payment
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {roadTaxPayments.map((roadTax) => {
              const status = getRoadTaxStatus(roadTax);
              return (
                <Card key={roadTax.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between">
                      <div className="space-y-2 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{formatBase(roadTax.amount)}</span>
                          <Badge variant={status.variant}>{status.label}</Badge>
                          <Badge variant="outline">
                            {roadTax.period_type === "half_year" ? "Half Year" : "Full Year"}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Calendar className="h-3.5 w-3.5" />
                            <span>
                              {format(new Date(roadTax.period_start), "MMM d, yyyy")} -{" "}
                              {format(new Date(roadTax.period_end), "MMM d, yyyy")}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <DollarSign className="h-3.5 w-3.5" />
                            <span>Paid: {format(new Date(roadTax.payment_date), "MMM d, yyyy")}</span>
                          </div>
                        </div>

                        {roadTax.notes && (
                          <p className="text-sm text-muted-foreground italic">
                            {roadTax.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleEdit(roadTax)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(roadTax.id)}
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

      {/* Road Tax Dialog */}
      <VehicleRoadTaxDialog
        vehicleId={vehicle.id}
        roadTax={editingRoadTax}
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditingRoadTax(null);
        }}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("messages.confirmDelete")}</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the
              road tax payment record.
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
