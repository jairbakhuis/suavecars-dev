import { useState, useEffect } from "react";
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
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useCurrency } from "@/hooks/use-currency";
import { useRentalExtras, RentalExtra } from "@/hooks/use-rental-extras";
import {
  useCreateCustomerException,
  useUpdateCustomerException,
} from "@/hooks/use-customer-exceptions";
import { CustomerException, ExceptionTargetType } from "@/lib/customer-exception-utils";
import { toast } from "sonner";
import { Loader2, Gift, DollarSign, Percent, Fuel, Gauge } from "lucide-react";
import { useTranslation } from "react-i18next";

interface ExceptionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: string;
  clientName: string;
  existingException?: CustomerException | null;
  existingExtraIds: string[];
  hasFuelException: boolean;
}

type ExtraExceptionType = "free" | "fixed_price" | "percentage_off";
type FuelExceptionType = "free" | "fuel_tolerance";

export function ExceptionFormDialog({
  open,
  onOpenChange,
  clientId,
  clientName,
  existingException,
  existingExtraIds,
  hasFuelException,
}: ExceptionFormDialogProps) {
  const { t } = useTranslation();
  const { format } = useCurrency();
  const { data: allExtras = [] } = useRentalExtras();
  const createException = useCreateCustomerException();
  const updateException = useUpdateCustomerException();

  const [targetType, setTargetType] = useState<ExceptionTargetType>("extra");
  const [selectedExtraId, setSelectedExtraId] = useState("");
  const [exceptionType, setExceptionType] = useState<string>("free");
  const [customPrice, setCustomPrice] = useState("");
  const [discountPercentage, setDiscountPercentage] = useState("");
  const [fuelToleranceEighths, setFuelToleranceEighths] = useState("2");
  const [notes, setNotes] = useState("");

  const isEditing = !!existingException;

  useEffect(() => {
    if (existingException) {
      setTargetType(existingException.target_type);
      setSelectedExtraId(existingException.rental_extra_id || "");
      setExceptionType(existingException.exception_type);
      setCustomPrice(existingException.custom_price?.toString() || "");
      setDiscountPercentage(existingException.discount_percentage?.toString() || "");
      setFuelToleranceEighths(existingException.fuel_tolerance_eighths?.toString() || "2");
      setNotes(existingException.notes || "");
    } else {
      setTargetType("extra");
      setSelectedExtraId("");
      setExceptionType("free");
      setCustomPrice("");
      setDiscountPercentage("");
      setFuelToleranceEighths("2");
      setNotes("");
    }
  }, [existingException, open]);

  // Reset exception type when target type changes
  useEffect(() => {
    if (!isEditing) {
      setExceptionType("free");
    }
  }, [targetType, isEditing]);

  const availableExtras = allExtras.filter(
    (e) => isEditing || !existingExtraIds.includes(e.id)
  );

  const selectedExtra = allExtras.find((e) => e.id === selectedExtraId);
  const normalPrice = selectedExtra
    ? selectedExtra.daily_rate > 0
      ? selectedExtra.daily_rate
      : selectedExtra.flat_fee || 0
    : 0;
  const isDaily = selectedExtra ? selectedExtra.daily_rate > 0 : false;
  const suffix = isDaily ? "/day" : " flat";

  const getResolvedPrice = (): number => {
    if (targetType === "fuel") return 0;
    switch (exceptionType) {
      case "free":
        return 0;
      case "fixed_price":
        return parseFloat(customPrice) || 0;
      case "percentage_off":
        const pct = parseFloat(discountPercentage) || 0;
        return normalPrice * (1 - pct / 100);
      default:
        return normalPrice;
    }
  };

  const resolvedPrice = getResolvedPrice();
  const savings = normalPrice - resolvedPrice;

  const isValid = () => {
    if (targetType === "extra") {
      if (!selectedExtraId) return false;
      if (exceptionType === "fixed_price") {
        const val = parseFloat(customPrice);
        return !isNaN(val) && val >= 0;
      }
      if (exceptionType === "percentage_off") {
        const val = parseFloat(discountPercentage);
        return !isNaN(val) && val >= 1 && val <= 100;
      }
      return true;
    }
    if (targetType === "fuel") {
      if (exceptionType === "fuel_tolerance") {
        const val = parseInt(fuelToleranceEighths);
        return !isNaN(val) && val >= 1 && val <= 8;
      }
      return exceptionType === "free";
    }
    return false;
  };

  const handleSave = async () => {
    try {
      if (isEditing && existingException) {
        await updateException.mutateAsync({
          id: existingException.id,
          target_type: targetType,
          exception_type: exceptionType as any,
          rental_extra_id: targetType === "extra" ? selectedExtraId : null,
          custom_price: targetType === "extra" && exceptionType === "fixed_price" ? parseFloat(customPrice) : null,
          discount_percentage: targetType === "extra" && exceptionType === "percentage_off" ? parseFloat(discountPercentage) : null,
          fuel_tolerance_eighths: targetType === "fuel" && exceptionType === "fuel_tolerance" ? parseInt(fuelToleranceEighths) : null,
          notes: notes || null,
        });
        toast.success(t("exceptions.updated", "Exception updated"));
      } else {
        await createException.mutateAsync({
          client_id: clientId,
          target_type: targetType,
          rental_extra_id: targetType === "extra" ? selectedExtraId : null,
          exception_type: exceptionType as any,
          custom_price: targetType === "extra" && exceptionType === "fixed_price" ? parseFloat(customPrice) : null,
          discount_percentage: targetType === "extra" && exceptionType === "percentage_off" ? parseFloat(discountPercentage) : null,
          fuel_tolerance_eighths: targetType === "fuel" && exceptionType === "fuel_tolerance" ? parseInt(fuelToleranceEighths) : null,
          notes: notes || null,
          is_active: true,
        });
        toast.success(
          targetType === "fuel"
            ? t("exceptions.fuelAdded", "Fuel exception added")
            : t("exceptions.added", "Exception added for {{name}}", { name: selectedExtra?.name })
        );
      }
      onOpenChange(false);
    } catch (error: any) {
      toast.error(error.message || t("exceptions.saveFailed", "Failed to save exception"));
    }
  };

  const isPending = createException.isPending || updateException.isPending;
  const priceWarning =
    targetType === "extra" &&
    exceptionType === "fixed_price" &&
    parseFloat(customPrice) >= normalPrice &&
    normalPrice > 0;

  const showFuelOption = !hasFuelException || (isEditing && existingException?.target_type === "fuel");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditing
              ? t("exceptions.editException", "Edit Exception")
              : t("exceptions.addException", "Add Exception")}
          </DialogTitle>
          <p className="text-sm text-muted-foreground">
            {t("exceptions.forCustomer", "for {{name}}", { name: clientName })}
          </p>
        </DialogHeader>

        <div className="space-y-4">
          {/* Target type selector */}
          {!isEditing && (
            <div className="space-y-2">
              <Label>{t("exceptions.targetType", "What to configure")}</Label>
              <div className="grid grid-cols-2 gap-2">
                <Card
                  className={`cursor-pointer transition-colors ${
                    targetType === "extra"
                      ? "border-primary bg-primary/5"
                      : "hover:border-primary/50"
                  }`}
                  onClick={() => setTargetType("extra")}
                >
                  <CardContent className="p-3 flex items-center gap-2">
                    <DollarSign className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="font-medium text-sm">{t("exceptions.extraAddon", "Extra / Add-On")}</p>
                    </div>
                  </CardContent>
                </Card>
                <Card
                  className={`cursor-pointer transition-colors ${
                    targetType === "fuel"
                      ? "border-primary bg-primary/5"
                      : showFuelOption
                      ? "hover:border-primary/50"
                      : "opacity-50 cursor-not-allowed"
                  }`}
                  onClick={() => showFuelOption && setTargetType("fuel")}
                >
                  <CardContent className="p-3 flex items-center gap-2">
                    <Fuel className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="font-medium text-sm">{t("exceptions.fuelCharges", "Fuel Charges")}</p>
                      {!showFuelOption && (
                        <p className="text-xs text-muted-foreground">Already set</p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {/* Extra selector - only for extra target type */}
          {targetType === "extra" && (
            <div className="space-y-2">
              <Label>{t("exceptions.selectExtra", "Extra or Add-On")}</Label>
              <Select
                value={selectedExtraId}
                onValueChange={setSelectedExtraId}
                disabled={isEditing}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("exceptions.selectExtraPlaceholder", "Select an extra...")} />
                </SelectTrigger>
                <SelectContent>
                  {availableExtras.map((extra) => (
                    <SelectItem key={extra.id} value={extra.id}>
                      {extra.name} — {format(extra.daily_rate > 0 ? extra.daily_rate : extra.flat_fee || 0)}
                      {extra.daily_rate > 0 ? "/day" : " flat"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!isEditing && existingExtraIds.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {t("exceptions.alreadyExcepted", "{{count}} extra(s) already have exceptions set.", {
                    count: existingExtraIds.length,
                  })}
                </p>
              )}
            </div>
          )}

          {/* Exception type cards - different for extra vs fuel */}
          <div className="space-y-2">
            <Label>{t("exceptions.exceptionType", "Exception Type")}</Label>
            <div className="grid gap-2">
              {targetType === "extra" ? (
                <>
                  {[
                    {
                      type: "free",
                      icon: Gift,
                      title: t("exceptions.freeWaived", "Free / Waived"),
                      desc: t("exceptions.freeDesc", "This extra is completely free for this customer. $0 charged."),
                    },
                    {
                      type: "fixed_price",
                      icon: DollarSign,
                      title: t("exceptions.customFixedPrice", "Custom Fixed Price"),
                      desc: t("exceptions.fixedDesc", "Charge a specific flat or per-day price instead of the normal price."),
                    },
                    {
                      type: "percentage_off",
                      icon: Percent,
                      title: t("exceptions.percentageDiscount", "Percentage Discount"),
                      desc: t("exceptions.percentageDesc", "Charge a percentage less than the normal price."),
                    },
                  ].map(({ type, icon: Icon, title, desc }) => (
                    <Card
                      key={type}
                      className={`cursor-pointer transition-colors ${
                        exceptionType === type
                          ? "border-primary bg-primary/5"
                          : "hover:border-primary/50"
                      }`}
                      onClick={() => setExceptionType(type)}
                    >
                      <CardContent className="p-3 flex items-start gap-3">
                        <Icon className="h-5 w-5 mt-0.5 text-muted-foreground" />
                        <div>
                          <p className="font-medium text-sm">{title}</p>
                          <p className="text-xs text-muted-foreground">{desc}</p>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </>
              ) : (
                <>
                  {[
                    {
                      type: "free",
                      icon: Gift,
                      title: t("exceptions.fuelFreeTitle", "Fuel Waived"),
                      desc: t("exceptions.fuelFreeDesc", "Never charge this customer for any fuel difference, regardless of amount."),
                    },
                    {
                      type: "fuel_tolerance",
                      icon: Gauge,
                      title: t("exceptions.fuelToleranceTitle", "Fuel Tolerance"),
                      desc: t("exceptions.fuelToleranceDesc", "Allow up to X/8 fuel difference without charging. Only charge for excess beyond the tolerance."),
                    },
                  ].map(({ type, icon: Icon, title, desc }) => (
                    <Card
                      key={type}
                      className={`cursor-pointer transition-colors ${
                        exceptionType === type
                          ? "border-primary bg-primary/5"
                          : "hover:border-primary/50"
                      }`}
                      onClick={() => setExceptionType(type)}
                    >
                      <CardContent className="p-3 flex items-start gap-3">
                        <Icon className="h-5 w-5 mt-0.5 text-muted-foreground" />
                        <div>
                          <p className="font-medium text-sm">{title}</p>
                          <p className="text-xs text-muted-foreground">{desc}</p>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </>
              )}
            </div>
          </div>

          {/* Conditional fields for extra types */}
          {targetType === "extra" && exceptionType === "fixed_price" && (
            <div className="space-y-2">
              <Label>{t("exceptions.customPriceLabel", "Custom Price")}</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                placeholder="0.00"
              />
              {priceWarning && (
                <p className="text-xs text-yellow-600 dark:text-yellow-400">
                  {t(
                    "exceptions.priceWarning",
                    "This is equal to or higher than the normal price ({{price}}). Are you sure?",
                    { price: format(normalPrice) }
                  )}
                </p>
              )}
            </div>
          )}

          {targetType === "extra" && exceptionType === "percentage_off" && (
            <div className="space-y-2">
              <Label>{t("exceptions.discountLabel", "Discount (%)")}</Label>
              <Input
                type="number"
                min="1"
                max="100"
                step="1"
                value={discountPercentage}
                onChange={(e) => setDiscountPercentage(e.target.value)}
                placeholder="50"
              />
              {selectedExtra && parseFloat(discountPercentage) > 0 && (
                <p className="text-xs text-muted-foreground">
                  {t("exceptions.customerPays", "Customer pays: {{price}}", {
                    price: `${format(resolvedPrice)}${suffix}`,
                  })}{" "}
                  ({discountPercentage}% off {format(normalPrice)}
                  {suffix})
                </p>
              )}
            </div>
          )}

          {/* Fuel tolerance field */}
          {targetType === "fuel" && exceptionType === "fuel_tolerance" && (
            <div className="space-y-2">
              <Label>{t("exceptions.fuelToleranceLabel", "Tolerance (1/8 increments)")}</Label>
              <Select
                value={fuelToleranceEighths}
                onValueChange={setFuelToleranceEighths}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <SelectItem key={n} value={n.toString()}>
                      {n}/8 tank {n === 8 ? "(full tank)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {t(
                  "exceptions.fuelToleranceHint",
                  "If the fuel difference is up to {{n}}/8, no fuel charge will apply. Only the excess beyond {{n}}/8 will be charged.",
                  { n: fuelToleranceEighths }
                )}
              </p>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-2">
            <Label>{t("common.notes")} ({t("exceptions.optional", "optional")})</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t(
                "exceptions.notesPlaceholder",
                "e.g. Corporate account — fuel policy waived per signed agreement"
              )}
              rows={2}
            />
            <p className="text-xs text-muted-foreground">
              {t("exceptions.notesHint", "This note is for your reference only. Not shown to customer.")}
            </p>
          </div>

          {/* Live preview */}
          {targetType === "extra" && selectedExtra && (
            <Card className="bg-muted/50">
              <CardContent className="p-4 space-y-1">
                <p className="font-semibold text-sm">{selectedExtra.name}</p>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">
                    {t("exceptions.normalPrice", "Normal price")}:
                  </span>
                  <span>
                    {format(normalPrice)}
                    {suffix}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">
                    {t("exceptions.thisCustomer", "This customer")}:
                  </span>
                  <span className="font-semibold">
                    {exceptionType === "free" ? (
                      <Badge variant="secondary" className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                        FREE
                      </Badge>
                    ) : (
                      `${format(resolvedPrice)}${suffix}`
                    )}
                  </span>
                </div>
                {savings > 0 && (
                  <div className="flex justify-between text-sm text-green-600 dark:text-green-400">
                    <span>{t("exceptions.saves", "Saves")}:</span>
                    <span>
                      {format(savings)}
                      {isDaily ? " per day" : ""}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Fuel preview */}
          {targetType === "fuel" && (
            <Card className="bg-muted/50">
              <CardContent className="p-4 space-y-1">
                <p className="font-semibold text-sm flex items-center gap-2">
                  <Fuel className="h-4 w-4" />
                  {t("exceptions.fuelException", "Fuel Exception")}
                </p>
                {exceptionType === "free" ? (
                  <p className="text-sm text-green-600 dark:text-green-400">
                    {t("exceptions.fuelFreePreview", "This customer will never be charged for fuel differences, regardless of how much fuel is missing at return.")}
                  </p>
                ) : exceptionType === "fuel_tolerance" ? (
                  <div className="space-y-1 text-sm">
                    <p className="text-muted-foreground">
                      {t(
                        "exceptions.fuelTolerancePreview",
                        "Up to {{n}}/8 tank difference will be tolerated at no charge.",
                        { n: fuelToleranceEighths }
                      )}
                    </p>
                    <p className="text-muted-foreground">
                      {t(
                        "exceptions.fuelToleranceExample",
                        "Example: If pickup is Full (8/8) and return is {{returnLevel}}, no charge. If return is lower, only the excess is charged.",
                        { returnLevel: `${8 - parseInt(fuelToleranceEighths)}/8` }
                      )}
                    </p>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button onClick={handleSave} disabled={!isValid() || isPending}>
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isEditing
              ? t("exceptions.updateException", "Update Exception")
              : t("exceptions.saveException", "Save Exception")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
