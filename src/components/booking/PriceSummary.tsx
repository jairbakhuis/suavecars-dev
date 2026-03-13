import { Separator } from "@/components/ui/separator";
import { useCurrency } from "@/hooks/use-currency";
import { useBusinessSettings } from "@/hooks/use-settings";
import { useTranslation } from "react-i18next";
import { calculateTieredPricing, formatTieredBreakdown, calculateTax, extractTaxFromInclusive, type TieredRates } from "@/lib/pricing-utils";

interface PriceSummaryProps {
  dailyRate: number;
  days: number;
  extras?: { name: string; price: number }[];
  pickupFee?: number;
  dropoffFee?: number;
  deposit?: number;
  showDeposit?: boolean;
  weeklyRate?: number | null;
  monthlyRate?: number | null;
  couponDiscount?: number;
  couponLabel?: string;
  freeDaysApplied?: number;
}

export function PriceSummary({
  dailyRate,
  days,
  extras = [],
  pickupFee = 0,
  dropoffFee = 0,
  deposit = 0,
  showDeposit = true,
  weeklyRate,
  monthlyRate,
  couponDiscount = 0,
  couponLabel,
  freeDaysApplied,
}: PriceSummaryProps) {
  const { format } = useCurrency();
  const { t } = useTranslation();
  const { data: settings = [] } = useBusinessSettings();

  const taxRate = parseFloat(settings.find((s) => s.key === "tax_rate")?.value || "0");
  const ratesIncludeTax = settings.find((s) => s.key === "rates_include_tax")?.value === "true";

  const tiered = calculateTieredPricing(days, { dailyRate, weeklyRate, monthlyRate });
  const rentalTotal = tiered.rentalTotal;
  const extrasTotal = extras.reduce((sum, extra) => sum + extra.price, 0);
  const locationFees = pickupFee + dropoffFee;
  const subtotal = rentalTotal + extrasTotal + locationFees;
  const subtotalAfterDiscount = subtotal - couponDiscount;
  const taxResult = calculateTax(subtotalAfterDiscount, taxRate, ratesIncludeTax);
  const taxAmount = taxResult.taxAmount;
  const total = taxResult.total;

  const breakdownLabel = formatTieredBreakdown(tiered);

  // Tax-inclusive display mode
  const showInclusiveBreakdown = ratesIncludeTax && taxRate > 0;

  // For inclusive mode, extract tax from each line item for display
  const getExTax = (amount: number) => showInclusiveBreakdown ? extractTaxFromInclusive(amount, taxRate).exTax : amount;

  // Calculate aggregate tax from total (not per-line) to avoid rounding issues
  const inclusiveTaxInfo = showInclusiveBreakdown ? extractTaxFromInclusive(total, taxRate) : null;

  return (
    <div className="rounded-lg border bg-card p-6 space-y-4">
      <h3 className="font-semibold text-lg">{t("booking.priceSummary.title")}</h3>

      <div className="space-y-2 text-sm">
        {tiered.months > 0 && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">
              {tiered.months} {tiered.months === 1 ? t("common.month", "month") : t("common.months", "months")} × {format(monthlyRate || dailyRate * 30)}
            </span>
            <span>{format(getExTax(tiered.monthlyTotal))}</span>
          </div>
        )}
        {tiered.weeks > 0 && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">
              {tiered.weeks} {tiered.weeks === 1 ? t("common.week", "week") : t("common.weeks", "weeks")} × {format(weeklyRate || dailyRate * 7)}
            </span>
            <span>{format(getExTax(tiered.weeklyTotal))}</span>
          </div>
        )}
        {tiered.days > 0 && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">
              {tiered.days} {tiered.days === 1 ? t("common.day") : t("common.days")} × {format(dailyRate)}
            </span>
            <span>{format(getExTax(tiered.dailyTotal))}</span>
          </div>
        )}

        {extras.map((extra, index) => (
          <div key={index} className="flex justify-between">
            <span className="text-muted-foreground">{extra.name}</span>
            <span>{format(getExTax(extra.price))}</span>
          </div>
        ))}

        {pickupFee > 0 && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t("booking.priceSummary.pickupFee")}</span>
            <span>{format(getExTax(pickupFee))}</span>
          </div>
        )}
        {dropoffFee > 0 && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t("booking.priceSummary.dropoffFee")}</span>
            <span>{format(getExTax(dropoffFee))}</span>
          </div>
        )}
      </div>

      {couponDiscount > 0 && (
        <div className="space-y-1 text-sm">
          <div className="flex justify-between text-green-600 dark:text-green-400">
            <span className="flex items-center gap-1">
              🎉 {freeDaysApplied ? `${freeDaysApplied} Free Day${freeDaysApplied !== 1 ? "s" : ""} Applied` : (couponLabel || "Coupon Discount")}
            </span>
            <span>-{format(showInclusiveBreakdown ? getExTax(couponDiscount) : couponDiscount)}</span>
          </div>
        </div>
      )}

      {showInclusiveBreakdown && inclusiveTaxInfo ? (
        <>
          <Separator />
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("booking.priceSummary.subtotal", "Subtotal")} (excl. tax)</span>
              <span>{format(inclusiveTaxInfo.exTax)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("booking.priceSummary.tax", "Tax")} ({taxRate}%)</span>
              <span>{format(inclusiveTaxInfo.tax)}</span>
            </div>
          </div>
          <Separator />
          <div className="flex justify-between font-semibold text-lg">
            <span>{t("booking.priceSummary.total")} (incl. tax)</span>
            <span>{format(total)}</span>
          </div>
        </>
      ) : (
        <>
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
        </>
      )}

      {showDeposit && deposit > 0 && (
        <div className="flex justify-between text-sm text-muted-foreground">
          <span>{t("booking.priceSummary.securityDeposit")}</span>
          <span>{format(deposit)}</span>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        {t("booking.priceSummary.paymentNote")}
      </p>
      <p className="text-xs text-muted-foreground italic">
        {t("booking.priceSummary.rentalPeriodNote", "Rental periods are calculated per 24 hours. Any started 24-hour period is charged as a full rental day.")}
      </p>
    </div>
  );
}
