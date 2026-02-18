import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useCurrency } from "@/hooks/use-currency";
import { useTranslation } from "react-i18next";
import { renderIcon } from "@/components/ui/icon-picker";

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
}

export function ExtrasSelector({
  extras,
  selectedExtras,
  onExtraToggle,
  days,
}: ExtrasSelectorProps) {
  const { format } = useCurrency();
  const { t } = useTranslation();

  const calculateExtraPrice = (extra: Extra) => {
    if (extra.flat_fee && extra.flat_fee > 0) {
      return extra.flat_fee;
    }
    return extra.daily_rate * days;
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
        const price = calculateExtraPrice(extra);
        const priceLabel = extra.flat_fee && extra.flat_fee > 0 
          ? format(price) 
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
            </div>
            <div className="text-right">
              <span className="font-semibold">{priceLabel}</span>
              {!extra.flat_fee && days > 1 && (
                <p className="text-xs text-muted-foreground">
                  {t("booking.extras.total")}: {format(price)}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}