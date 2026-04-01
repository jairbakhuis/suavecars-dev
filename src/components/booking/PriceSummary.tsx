import { Separator } from "@/components/ui/separator";
import { useCurrency } from "@/hooks/use-currency";
import { useBusinessSettings } from "@/hooks/use-settings";
import { useTranslation } from "react-i18next";
import { calculateRentalRate, calculateTax, extractTaxFromInclusive } from "@/lib/pricing-utils";

interface PriceSummaryProps {
  dailyRate: number;
  days: number;
  extras?: { name: string; price: number }[];
  pickupFee?: number;
  dropoffFee?: number;
  deposit?: number;
  showDeposit?: boolean;
  weeklyDiscountPct?: number | null;
  monthlyDiscountPct?: number | null;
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
  weeklyDiscountPct,
  monthlyDiscountPct,
  couponDiscount = 0,
  couponLabel,
  freeDaysApplied,
}: PriceSummaryProps) {
  const { format } = useCurrency();
  const { t } = useTranslation();
  const { data: settings = [] } = useBusinessSettings();

  const taxRate = parseFloat(settings.find((s) => s.key === "tax_rate")?.value || "0");
  const ratesIncludeTax = settings.find((s) => s.key === "rates_include_tax")?.value === "true";

  const rateResult = calculateRentalRate(dailyRate, days, weeklyDiscountPct, monthlyDiscountPct);
  const rentalTotal = rateResult.total;
  const fullRateTotal = rateResult.fullRateTotal;
  const tieredDiscountAmount = rateResult.tieredDiscountAmount;
  const extrasTotal = extras.reduce((sum, extra) => sum + extra.price, 0);
  const locationFees = pickupFee + dropoffFee;
  const subtotal = fullRateTotal + extrasTotal + locationFees;
  const totalDiscounts = tieredDiscountAmount + couponDiscount;
  const subtotalAfterDiscount = subtotal - totalDiscounts;

  // Tax only applies to taxable items (rental + extras), NOT location fees
  const taxableAmount = Math.max(0, fullRateTotal + extrasTotal - totalDiscounts);
  const nonTaxableAmount = locationFees;

  let total: number;
  let taxAmount: number;

  if (ratesIncludeTax && taxRate > 0) {
    // Tax-inclusive: taxable amount already includes tax
    total = taxableAmount + nonTaxableAmount;
    const extracted = extractTaxFromInclusive(taxableAmount, taxRate);
    taxAmount = extracted.tax;
  } else {
    const taxResult = calculateTax(taxableAmount, taxRate, false);
    taxAmount = taxResult.taxAmount;
    total = taxResult.total + nonTaxableAmount;
  }

  // Tax-inclusive display mode
  const showInclusiveBreakdown = ratesIncludeTax && taxRate > 0;

  // Extract tax from the final discounted total only — never per line item
  const inclusiveTaxInfo = showInclusiveBreakdown ? extractTaxFromInclusive(total, taxRate) : null;

  return (
    <div className="rounded-lg border bg-card p-6 space-y-4">
      <h3 className="font-semibold text-lg">{t("booking.priceSummary.title")}</h3>

      <div className="space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">
            {days} {days === 1 ? t("common.day") : t("common.days")} × {format(dailyRate)}/day
          </span>
          <span>{format(fullRateTotal)}</span>
        </div>

        {tieredDiscountAmount > 0 && (
          <div className="flex justify-between text-green-600 dark:text-green-400">
            <span>{rateResult.tierLabel}</span>
            <span>-{format(tieredDiscountAmount)}</span>
          </div>
        )}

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

      {couponDiscount > 0 && (
        <div className="space-y-1 text-sm">
          <div className="flex justify-between text-green-600 dark:text-green-400">
            <span className="flex items-center gap-1">
              🎉 {freeDaysApplied ? `${freeDaysApplied} Free Day${freeDaysApplied !== 1 ? "s" : ""} Applied` : (couponLabel || "Coupon Discount")}
            </span>
            <span>-{format(couponDiscount)}</span>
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
