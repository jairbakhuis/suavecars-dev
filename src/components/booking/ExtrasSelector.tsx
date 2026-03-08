import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useCurrency } from "@/hooks/use-currency";
import { useTranslation } from "react-i18next";
import { renderIcon } from "@/components/ui/icon-picker";
import { CustomerException, resolveCustomerPrice } from "@/lib/customer-exception-utils";
import { Tag } from "lucide-react";

interface Extra {
  id: string;
  name: string;
  description: string | null;
  daily_rate: number;
  flat_fee: number | null;
  icon?: string | null;
}

interface ExtrasSelectorProps {
  extras: Extra[];
  selectedExtras: string[];
  onExtraToggle: (extraId: string) => void;
  days: number;
  customerExceptions?: CustomerException[];
  /** When true (admin context), show "Special pricing applied" labels */
  showExceptionLabels?: boolean;
}

export function ExtrasSelector({
  extras,
  selectedExtras,
  onExtraToggle,
  days,
  customerExceptions = [],
  showExceptionLabels = false,
}: ExtrasSelectorProps) {
  const { format } = useCurrency();
  const { t } = useTranslation();

  const calculateExtraPrice = (extra: Extra) => {
    if (extra.flat_fee && extra.flat_fee > 0) {
      return extra.flat_fee;
    }
    return extra.daily_rate * days;
  };

  const getNormalUnitPrice = (extra: Extra) => {
    return extra.daily_rate > 0 ? extra.daily_rate : extra.flat_fee || 0;
  };

  if (extras.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        {t("booking.extras.noExtras")}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {extras.map((extra) => {
        const isSelected = selectedExtras.includes(extra.id);
        const normalUnitPrice = getNormalUnitPrice(extra);
        const isDaily = extra.daily_rate > 0;

        // Resolve customer exception pricing
        const resolved = resolveCustomerPrice(customerExceptions, extra.id, normalUnitPrice);
        const hasException = resolved.exception !== null;

        // Calculate actual total price with exception applied
        const effectiveUnitPrice = resolved.price;
        const effectiveTotalPrice = isDaily
          ? effectiveUnitPrice * days
          : effectiveUnitPrice;
        const normalTotalPrice = calculateExtraPrice(extra);

        const priceLabel = hasException
          ? resolved.price === 0
            ? t("common.free", "FREE")
            : isDaily
              ? `${format(effectiveUnitPrice)}/${t("common.day")}`
              : format(effectiveUnitPrice)
          : extra.flat_fee && extra.flat_fee > 0
            ? format(normalTotalPrice)
            : `${format(extra.daily_rate)}/${t("common.day")}`;

        return (
          <div
            key={extra.id}
            className={`flex items-start gap-4 p-4 rounded-lg border transition-colors cursor-pointer ${
              isSelected ? "border-primary bg-primary/5" : "hover:bg-muted/50"
            }`}
            onClick={() => onExtraToggle(extra.id)}
          >
            <Checkbox
              id={`extra-${extra.id}`}
              checked={isSelected}
              onCheckedChange={() => onExtraToggle(extra.id)}
              className="mt-1"
            />
            <div className="flex-1">
              <Label
                htmlFor={`extra-${extra.id}`}
                className="font-medium cursor-pointer flex items-center gap-2"
              >
                {extra.icon && (
                  <span className="text-muted-foreground">
                    {renderIcon(extra.icon, "h-4 w-4")}
                  </span>
                )}
                {extra.name}
              </Label>
              {extra.description && (
                <p className="text-sm text-muted-foreground mt-1">
                  {extra.description}
                </p>
              )}
              {hasException && showExceptionLabels && (
                <div className="flex items-center gap-1 mt-1 text-xs text-primary">
                  <Tag className="h-3 w-3" />
                  <span>{t("exceptions.specialPricingApplied", "Special pricing applied")}</span>
                </div>
              )}
            </div>
            <div className="text-right">
              {hasException ? (
                <div>
                  {resolved.price === 0 ? (
                    <Badge variant="secondary" className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                      FREE
                    </Badge>
                  ) : (
                    <span className="font-semibold">{priceLabel}</span>
                  )}
                  {showExceptionLabels && (
                    <p className="text-xs text-muted-foreground line-through">
                      {isDaily
                        ? `${format(normalUnitPrice)}/${t("common.day")}`
                        : format(normalUnitPrice)}
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <span className="font-semibold">{priceLabel}</span>
                  {!extra.flat_fee && days > 1 && (
                    <p className="text-xs text-muted-foreground">
                      {t("booking.extras.total")}: {format(normalTotalPrice)}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
