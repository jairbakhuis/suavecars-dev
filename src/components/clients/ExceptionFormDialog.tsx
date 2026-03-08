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
import { CustomerException } from "@/lib/customer-exception-utils";
import { toast } from "sonner";
import { Loader2, Gift, DollarSign, Percent } from "lucide-react";
import { useTranslation } from "react-i18next";

interface ExceptionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: string;
  clientName: string;
  existingException?: CustomerException | null;
  existingExtraIds: string[];
}

type ExceptionType = "free" | "fixed_price" | "percentage_off";

export function ExceptionFormDialog({
  open,
  onOpenChange,
  clientId,
  clientName,
  existingException,
  existingExtraIds,
}: ExceptionFormDialogProps) {
  const { t } = useTranslation();
  const { format } = useCurrency();
  const { data: allExtras = [] } = useRentalExtras();
  const createException = useCreateCustomerException();
  const updateException = useUpdateCustomerException();

  const [selectedExtraId, setSelectedExtraId] = useState("");
  const [exceptionType, setExceptionType] = useState<ExceptionType>("free");
  const [customPrice, setCustomPrice] = useState("");
  const [discountPercentage, setDiscountPercentage] = useState("");
  const [notes, setNotes] = useState("");

  const isEditing = !!existingException;

  useEffect(() => {
    if (existingException) {
      setSelectedExtraId(existingException.rental_extra_id);
      setExceptionType(existingException.exception_type);
      setCustomPrice(existingException.custom_price?.toString() || "");
      setDiscountPercentage(existingException.discount_percentage?.toString() || "");
      setNotes(existingException.notes || "");
    } else {
      setSelectedExtraId("");
      setExceptionType("free");
      setCustomPrice("");
      setDiscountPercentage("");
      setNotes("");
    }
  }, [existingException, open]);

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
  };

  const handleSave = async () => {
    try {
      if (isEditing && existingException) {
        await updateException.mutateAsync({
          id: existingException.id,
          exception_type: exceptionType,
          custom_price: exceptionType === "fixed_price" ? parseFloat(customPrice) : null,
          discount_percentage: exceptionType === "percentage_off" ? parseFloat(discountPercentage) : null,
          notes: notes || null,
        });
        toast.success(t("exceptions.updated", "Exception updated"));
      } else {
        await createException.mutateAsync({
          client_id: clientId,
          rental_extra_id: selectedExtraId,
          exception_type: exceptionType,
          custom_price: exceptionType === "fixed_price" ? parseFloat(customPrice) : null,
          discount_percentage: exceptionType === "percentage_off" ? parseFloat(discountPercentage) : null,
          notes: notes || null,
          is_active: true,
        });
        toast.success(
          t("exceptions.added", "Exception added for {{name}}", {
            name: selectedExtra?.name,
          })
        );
      }
      onOpenChange(false);
    } catch (error: any) {
      toast.error(error.message || t("exceptions.saveFailed", "Failed to save exception"));
    }
  };

  const isPending = createException.isPending || updateException.isPending;
  const priceWarning =
    exceptionType === "fixed_price" &&
    parseFloat(customPrice) >= normalPrice &&
    normalPrice > 0;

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
          {/* Extra selector */}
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

          {/* Exception type cards */}
          <div className="space-y-2">
            <Label>{t("exceptions.exceptionType", "Exception Type")}</Label>
            <div className="grid gap-2">
              {[
                {
                  type: "free" as ExceptionType,
                  icon: Gift,
                  title: t("exceptions.freeWaived", "Free / Waived"),
                  desc: t("exceptions.freeDesc", "This extra is completely free for this customer. $0 charged."),
                },
                {
                  type: "fixed_price" as ExceptionType,
                  icon: DollarSign,
                  title: t("exceptions.customFixedPrice", "Custom Fixed Price"),
                  desc: t("exceptions.fixedDesc", "Charge a specific flat or per-day price instead of the normal price."),
                },
                {
                  type: "percentage_off" as ExceptionType,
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
            </div>
          </div>

          {/* Conditional fields */}
          {exceptionType === "fixed_price" && (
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

          {exceptionType === "percentage_off" && (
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
          {selectedExtra && (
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
