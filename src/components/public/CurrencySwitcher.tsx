import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SUPPORTED_CURRENCIES } from "@/hooks/use-currency";
import { useDisplayCurrency } from "@/contexts/DisplayCurrencyContext";
import { useBusinessSettings } from "@/hooks/use-settings";

export function CurrencySwitcher() {
  const ctx = useDisplayCurrency();
  const { data: settings = [] } = useBusinessSettings();

  if (!ctx) return null;
  const { displayCurrency, setDisplayCurrency } = ctx;

  const baseCurrency = settings.find((s) => s.key === "currency")?.value || "EUR";

  // Gather which currencies have exchange rates configured (+ base currency itself)
  const availableCurrencies = SUPPORTED_CURRENCIES.filter((c) => {
    if (c.code === baseCurrency) return true;
    // Show if tenant configured a rate OR if a default fallback rate exists
    const rate = settings.find((s) => s.key === `exchange_rate_${c.code}`)?.value;
    return (rate && parseFloat(rate) > 0) || c.code !== baseCurrency;
  });

  // If only one currency available, don't show switcher
  if (availableCurrencies.length <= 1) return null;

  const currentValue = displayCurrency || baseCurrency;

  return (
    <Select value={currentValue} onValueChange={setDisplayCurrency}>
      <SelectTrigger className="w-[90px] h-8 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {availableCurrencies.map((curr) => (
          <SelectItem key={curr.code} value={curr.code}>
            <span className="flex items-center gap-1">
              <span className="font-mono">{curr.symbol}</span>
              <span>{curr.code}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
