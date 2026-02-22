import { useState, useEffect } from "react";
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
  VehicleRoadTax,
  useCreateVehicleRoadTax,
  useUpdateVehicleRoadTax,
} from "@/hooks/use-vehicle-road-tax";
import {
  useCurrency,
  SUPPORTED_CURRENCIES,
  formatCurrency,
  convertToBaseCurrency,
} from "@/hooks/use-currency";
import { useBusinessSettings } from "@/hooks/use-settings";

interface VehicleRoadTaxDialogProps {
  vehicleId: string;
  roadTax?: VehicleRoadTax | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function VehicleRoadTaxDialog({
  vehicleId,
  roadTax,
  open,
  onOpenChange,
}: VehicleRoadTaxDialogProps) {
  const { t } = useTranslation();
  const createMutation = useCreateVehicleRoadTax();
  const updateMutation = useUpdateVehicleRoadTax();
  const { baseCurrencyCode, currencySymbol: baseSymbol } = useCurrency();
  const { data: settings } = useBusinessSettings();

  // Calculate default period based on payment date
  const getDefaultPeriod = (paymentDate: string, periodType: string) => {
    if (!paymentDate) return { start: "", end: "" };
    const date = new Date(paymentDate);
    const year = date.getFullYear();
    const month = date.getMonth();

    let periodStart: Date;
    let periodEnd: Date;

    if (month < 6) {
      periodStart = new Date(year, 0, 1);
    } else {
      periodStart = new Date(year, 6, 1);
    }

    if (periodType === "half_year") {
      periodEnd = new Date(periodStart);
      periodEnd.setMonth(periodEnd.getMonth() + 6);
      periodEnd.setDate(periodEnd.getDate() - 1);
    } else {
      periodEnd = new Date(periodStart);
      periodEnd.setFullYear(periodEnd.getFullYear() + 1);
      periodEnd.setDate(periodEnd.getDate() - 1);
    }

    return {
      start: periodStart.toISOString().split("T")[0],
      end: periodEnd.toISOString().split("T")[0],
    };
  };

  const getInitialFormData = () => {
    const today = new Date().toISOString().split("T")[0];
    const period = getDefaultPeriod(roadTax?.payment_date || today, roadTax?.period_type || "half_year");
    return {
      amount: roadTax?.amount?.toString() || "",
      period_type: roadTax?.period_type || "half_year",
      payment_date: roadTax?.payment_date || today,
      period_start: roadTax?.period_start || period.start,
      period_end: roadTax?.period_end || period.end,
      notes: roadTax?.notes || "",
    };
  };

  const [formData, setFormData] = useState(getInitialFormData);
  const [inputCurrency, setInputCurrency] = useState(baseCurrencyCode);

  useEffect(() => {
    if (open) {
      setFormData(getInitialFormData());
      setInputCurrency(baseCurrencyCode);
    }
  }, [open, roadTax]);

  const handlePaymentDateChange = (newDate: string) => {
    const period = getDefaultPeriod(newDate, formData.period_type);
    setFormData({
      ...formData,
      payment_date: newDate,
      period_start: period.start,
      period_end: period.end,
    });
  };

  const handlePeriodTypeChange = (newType: string) => {
    const period = getDefaultPeriod(formData.payment_date, newType);
    setFormData({
      ...formData,
      period_type: newType as "half_year" | "full_year",
      period_start: period.start,
      period_end: period.end,
    });
  };

  const enteredAmount = parseFloat(formData.amount) || 0;
  const convertedAmount = convertToBaseCurrency(enteredAmount, inputCurrency, baseCurrencyCode, settings);
  const showConversion = inputCurrency !== baseCurrencyCode && enteredAmount > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      const finalAmount = convertToBaseCurrency(
        parseFloat(formData.amount) || 0,
        inputCurrency,
        baseCurrencyCode,
        settings
      );

      // Append original currency info to notes if converted
      let notes = formData.notes || "";
      if (inputCurrency !== baseCurrencyCode && enteredAmount > 0) {
        const currConfig = SUPPORTED_CURRENCIES.find((c) => c.code === inputCurrency);
        const origInfo = `Paid: ${currConfig?.symbol || ""}${parseFloat(formData.amount).toFixed(2)} ${inputCurrency}`;
        notes = notes ? `${notes}\n${origInfo}` : origInfo;
      }

      const roadTaxData = {
        vehicle_id: vehicleId,
        amount: finalAmount,
        period_type: formData.period_type as "half_year" | "full_year",
        payment_date: formData.payment_date,
        period_start: formData.period_start,
        period_end: formData.period_end,
        notes: notes || null,
      };

      if (roadTax) {
        await updateMutation.mutateAsync({ id: roadTax.id, ...roadTaxData });
        toast.success(t("messages.updateSuccess"));
      } else {
        await createMutation.mutateAsync(roadTaxData);
        toast.success(t("messages.saveSuccess"));
      }

      onOpenChange(false);
    } catch (error) {
      toast.error(t("messages.saveFailed"));
    }
  };

  const isEditing = !!roadTax;
  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit Road Tax Payment" : "Add Road Tax Payment"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="amount">Amount *</Label>
              <div className="flex gap-2">
                <Input
                  id="amount"
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.amount}
                  onChange={(e) =>
                    setFormData({ ...formData, amount: e.target.value })
                  }
                  placeholder="0.00"
                  required
                  className="flex-1"
                />
                <Select value={inputCurrency} onValueChange={setInputCurrency}>
                  <SelectTrigger className="w-[90px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {showConversion && (
                <p className="text-xs text-muted-foreground">
                  = {formatCurrency(convertedAmount, baseCurrencyCode)} (base)
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="period_type">Period Type *</Label>
              <Select
                value={formData.period_type}
                onValueChange={handlePeriodTypeChange}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select period" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="half_year">Half Year</SelectItem>
                  <SelectItem value="full_year">Full Year</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="payment_date">Payment Date *</Label>
            <Input
              id="payment_date"
              type="date"
              value={formData.payment_date}
              onChange={(e) => handlePaymentDateChange(e.target.value)}
              required
            />
            <p className="text-xs text-muted-foreground">
              The period will be automatically calculated based on the payment date
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="period_start">Period Start</Label>
              <Input
                id="period_start"
                type="date"
                value={formData.period_start}
                onChange={(e) =>
                  setFormData({ ...formData, period_start: e.target.value })
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="period_end">Period End</Label>
              <Input
                id="period_end"
                type="date"
                value={formData.period_end}
                onChange={(e) =>
                  setFormData({ ...formData, period_end: e.target.value })
                }
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">{t("common.notes")}</Label>
            <Textarea
              id="notes"
              value={formData.notes}
              onChange={(e) =>
                setFormData({ ...formData, notes: e.target.value })
              }
              placeholder="Additional notes..."
              rows={2}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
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
