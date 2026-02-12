import { Separator } from "@/components/ui/separator";
import { useCurrency } from "@/hooks/use-currency";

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

  const rentalTotal = dailyRate * days;
  const extrasTotal = extras.reduce((sum, extra) => sum + extra.price, 0);
  const locationFees = pickupFee + dropoffFee;
  const subtotal = rentalTotal + extrasTotal + locationFees;

  return (
    <div className="rounded-lg border bg-card p-6 space-y-4">
      <h3 className="font-semibold text-lg">Price Summary</h3>

      <div className="space-y-2 text-sm">
        {/* Rental */}
        <div className="flex justify-between">
          <span className="text-muted-foreground">
            Vehicle rental ({days} {days === 1 ? "day" : "days"})
          </span>
          <span>{format(rentalTotal)}</span>
        </div>

        {/* Extras */}
        {extras.map((extra, index) => (
          <div key={index} className="flex justify-between">
            <span className="text-muted-foreground">{extra.name}</span>
            <span>{format(extra.price)}</span>
          </div>
        ))}

        {/* Location fees */}
        {pickupFee > 0 && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">Pickup fee</span>
            <span>{format(pickupFee)}</span>
          </div>
        )}
        {dropoffFee > 0 && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">Drop-off fee</span>
            <span>{format(dropoffFee)}</span>
          </div>
        )}
      </div>

      <Separator />

      {/* Subtotal */}
      <div className="flex justify-between font-semibold text-lg">
        <span>Total</span>
        <span>{format(subtotal)}</span>
      </div>

      {/* Deposit */}
      {showDeposit && deposit > 0 && (
        <div className="flex justify-between text-sm text-muted-foreground">
          <span>Security deposit (refundable)</span>
          <span>{format(deposit)}</span>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Payment is due at pickup. We accept cash, debit, and credit cards.
      </p>
    </div>
  );
}
