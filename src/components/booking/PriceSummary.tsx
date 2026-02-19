import { Separator } from "@/components/ui/separator";
import { useCurrency } from "@/hooks/use-currency";
import { useBusinessSettings } from "@/hooks/use-settings";
import { useTranslation } from "react-i18next";

interface PriceSummaryProps {
  dailyRate: number;
  days: number;
  extras?: { name: string; price: number }[];
  pickupFee?: number;
  dropoffFee?: number;
  deposit?: number;
  showDeposit?: boolean;
}

export function PriceSummary({
  dailyRate,
  days,
  extras = [],
  pickupFee = 0,
  dropoffFee = 0,
  deposit = 0,
  showDeposit = true,
}: PriceSummaryProps) {
  const { format } = useCurrency();
  const { t } = useTranslation();
  const { data: settings = [] } = useBusinessSettings();

  const taxRate = parseFloat(settings.find((s) => s.key === "tax_rate")?.value || "0");

  const rentalTotal = dailyRate * days;
  const extrasTotal = extras.reduce((sum, extra) => sum + extra.price, 0);
  const locationFees = pickupFee + dropoffFee;
  const subtotal = rentalTotal + extrasTotal + locationFees;
  const taxAmount = taxRate > 0 ? subtotal * (taxRate / 100) : 0;
  const total = subtotal + taxAmount;

  const dayLabel = days === 1 ? t("common.day") : t("common.days");

  return (
    <div className="rounded-lg border bg-card p-6 space-y-4">
      <h3 className="font-semibold text-lg">{t("booking.priceSummary.title")}</h3>

      <div className="space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">
            {t("booking.priceSummary.vehicleRental", { days, dayLabel })}
          </span>
          <span>{format(rentalTotal)}</span>
        </div>

        {extras.map((extra, index) => (
          <div key={index} className="flex justify-between">
            <span className="text-muted-foreground">{extra.name}</span>
            <span>{format(extra.price)}</span>
          </div>
        ))}

        {pickupFee > 0 && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t("booking.priceSummary.pickupFee")}</span>
            <span>{format(pickupFee)}</span>
          </div>
        )}
        {dropoffFee > 0 && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t("booking.priceSummary.dropoffFee")}</span>
            <span>{format(dropoffFee)}</span>
          </div>
        )}
      </div>

      {taxRate > 0 && (
        <>
          <Separator />
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("booking.priceSummary.subtotal", "Subtotal")}</span>
              <span>{format(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("booking.priceSummary.tax", "Tax")} ({taxRate}%)</span>
              <span>{format(taxAmount)}</span>
            </div>
          </div>
        </>
      )}

      <Separator />

      <div className="flex justify-between font-semibold text-lg">
        <span>{t("booking.priceSummary.total")}</span>
        <span>{format(total)}</span>
      </div>

      {showDeposit && deposit > 0 && (
        <div className="flex justify-between text-sm text-muted-foreground">
          <span>{t("booking.priceSummary.securityDeposit")}</span>
          <span>{format(deposit)}</span>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        {t("booking.priceSummary.paymentNote")}
      </p>
    </div>
  );
}
