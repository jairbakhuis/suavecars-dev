import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  useCustomerExceptions,
  useUpdateCustomerException,
  useDeleteCustomerException,
} from "@/hooks/use-customer-exceptions";
import { useRentalExtras } from "@/hooks/use-rental-extras";
import { useCurrency } from "@/hooks/use-currency";
import {
  CustomerException,
  formatExceptionPrice,
  calculateSavings,
} from "@/lib/customer-exception-utils";
import { ExceptionFormDialog } from "./ExceptionFormDialog";
import { toast } from "sonner";
import { Plus, Edit, Trash2, Info, Tag, Fuel } from "lucide-react";
import { useTranslation } from "react-i18next";

interface CustomerExceptionsTabProps {
  clientId: string;
  clientName: string;
}

export function CustomerExceptionsTab({
  clientId,
  clientName,
}: CustomerExceptionsTabProps) {
  const { t } = useTranslation();
  const { format } = useCurrency();
  const { data: exceptions, isLoading } = useCustomerExceptions(clientId);
  const { data: extras = [] } = useRentalExtras();
  const updateException = useUpdateCustomerException();
  const deleteException = useDeleteCustomerException();

  const [formOpen, setFormOpen] = useState(false);
  const [editingException, setEditingException] = useState<CustomerException | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomerException | null>(null);

  const activeCount = (exceptions || []).filter((e) => e.is_active).length;
  const inactiveCount = (exceptions || []).filter((e) => !e.is_active).length;

  const getExtra = (extraId: string | null) => extraId ? extras.find((e) => e.id === extraId) : undefined;

  const getNormalPrice = (extra: ReturnType<typeof getExtra>) => {
    if (!extra) return 0;
    return extra.daily_rate > 0 ? extra.daily_rate : extra.flat_fee || 0;
  };

  const isDaily = (extra: ReturnType<typeof getExtra>) =>
    extra ? extra.daily_rate > 0 : false;

  const handleToggleActive = async (exception: CustomerException) => {
    try {
      await updateException.mutateAsync({
        id: exception.id,
        is_active: !exception.is_active,
      });
      toast.success(
        exception.is_active
          ? t("exceptions.deactivated", "Exception deactivated")
          : t("exceptions.activated", "Exception activated")
      );
    } catch {
      toast.error(t("exceptions.toggleFailed", "Failed to update exception"));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteException.mutateAsync(deleteTarget.id);
      toast.success(t("exceptions.deleted", "Exception removed"));
      setDeleteTarget(null);
    } catch {
      toast.error(t("exceptions.deleteFailed", "Failed to remove exception"));
    }
  };

  const handleEdit = (exception: CustomerException) => {
    setEditingException(exception);
    setFormOpen(true);
  };

  const handleAdd = () => {
    setEditingException(null);
    setFormOpen(true);
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  const existingExtraIds = (exceptions || [])
    .filter((e) => e.target_type === "extra" && e.rental_extra_id)
    .map((e) => e.rental_extra_id!);
  const hasFuelException = (exceptions || []).some((e) => e.target_type === "fuel");

  const getExceptionDisplayName = (exception: CustomerException) => {
    if (exception.target_type === "fuel") {
      return "Fuel Charges";
    }
    return getExtra(exception.rental_extra_id)?.name || "Unknown extra";
  };

  const getDeleteTargetName = () => {
    if (!deleteTarget) return "this exception";
    return getExceptionDisplayName(deleteTarget);
  };

  return (
    <div className="space-y-4">
      {/* Summary banner */}
      {exceptions && exceptions.length > 0 && (
        <div className="rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 p-3 text-sm">
          <div className="flex items-center gap-2 text-blue-700 dark:text-blue-300">
            <Info className="h-4 w-4" />
            <span>
              {t(
                "exceptions.summaryBanner",
                "This customer has {{count}} active pricing exception(s). These will be applied automatically on every booking.",
                { count: activeCount }
              )}
            </span>
          </div>
          {inactiveCount > 0 && (
            <p className="text-xs text-blue-600/70 dark:text-blue-400/70 mt-1 ml-6">
              {t(
                "exceptions.inactiveBanner",
                "{{count}} exception(s) are currently inactive and will not be applied.",
                { count: inactiveCount }
              )}
            </p>
          )}
        </div>
      )}

      {/* Header with Add button */}
      {exceptions && exceptions.length > 0 && (
        <div className="flex justify-end">
          <Button size="sm" onClick={handleAdd}>
            <Plus className="mr-1 h-4 w-4" />
            {t("exceptions.addException", "Add Exception")}
          </Button>
        </div>
      )}

      {/* Exceptions list */}
      {!exceptions || exceptions.length === 0 ? (
        <div className="text-center py-8 space-y-3">
          <Tag className="h-10 w-10 mx-auto text-muted-foreground/50" />
          <div>
            <p className="font-medium text-muted-foreground">
              {t("exceptions.noExceptions", "No special pricing set for this customer.")}
            </p>
            <p className="text-sm text-muted-foreground/70 mt-1">
              {t(
                "exceptions.noExceptionsDesc",
                "Add exceptions to waive or discount specific charges for this customer automatically on every booking."
              )}
            </p>
          </div>
          <Button onClick={handleAdd}>
            <Plus className="mr-1 h-4 w-4" />
            {t("exceptions.addException", "Add Exception")}
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          {(exceptions || []).map((exception) => {
            const isFuel = exception.target_type === "fuel";
            const extra = isFuel ? undefined : getExtra(exception.rental_extra_id);
            const normal = getNormalPrice(extra);
            const daily = isDaily(extra);
            const suffix = daily ? "/day" : " flat";
            const savings = isFuel ? 0 : calculateSavings(exception, normal);

            return (
              <Card key={exception.id} className={!exception.is_active ? "opacity-60" : ""}>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        {isFuel && <Fuel className="h-4 w-4 text-muted-foreground" />}
                        <span className="font-medium text-sm truncate">
                          {getExceptionDisplayName(exception)}
                        </span>
                        {exception.exception_type === "free" && (
                          <Badge variant="secondary" className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 text-xs">
                            {isFuel ? "WAIVED" : "FREE"}
                          </Badge>
                        )}
                        {exception.exception_type === "fuel_tolerance" && (
                          <Badge variant="secondary" className="text-xs">
                            {exception.fuel_tolerance_eighths}/8 tolerance
                          </Badge>
                        )}
                        {!exception.is_active && (
                          <Badge variant="outline" className="text-xs">
                            {t("common.inactive")}
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                        {isFuel ? (
                          <span>
                            {exception.exception_type === "free"
                              ? "No fuel charges will apply"
                              : `Up to ${exception.fuel_tolerance_eighths}/8 tank difference tolerated`}
                          </span>
                        ) : (
                          <>
                            <span>
                              {t("exceptions.normalLabel", "Normal")}: {format(normal)}
                              {suffix}
                            </span>
                            <span>→</span>
                            <span className="font-medium text-foreground">
                              {formatExceptionPrice(exception, normal, daily)}
                            </span>
                            {savings > 0 && (
                              <span className="text-green-600 dark:text-green-400">
                                {t("exceptions.savesAmount", "Saves {{amount}}", {
                                  amount: `${format(savings)}${daily ? "/day" : ""}`,
                                })}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                      {exception.notes && (
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <p className="text-xs text-muted-foreground/70 mt-1 truncate max-w-xs">
                                {exception.notes}
                              </p>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p className="max-w-sm">{exception.notes}</p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={exception.is_active}
                        onCheckedChange={() => handleToggleActive(exception)}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => handleEdit(exception)}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(exception)}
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

      {/* Form dialog */}
      <ExceptionFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        clientId={clientId}
        clientName={clientName}
        existingException={editingException}
        existingExtraIds={existingExtraIds}
        hasFuelException={hasFuelException}
      />

      {/* Delete confirmation */}
      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("exceptions.removeTitle", "Remove exception for {{name}}?", {
                name: getDeleteTargetName(),
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.target_type === "fuel"
                ? t(
                    "exceptions.removeFuelDesc",
                    "This customer will be charged the normal fuel rate on future returns. This will not affect returns that have already been completed."
                  )
                : t(
                    "exceptions.removeDesc",
                    "This customer will be charged the normal price for this extra on future bookings. This will not affect bookings that have already been confirmed."
                  )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("exceptions.removeException", "Remove Exception")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
