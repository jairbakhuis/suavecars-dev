import { useBusinessSettings } from "@/hooks/use-settings";
import { formatCurrency } from "@/hooks/use-currency";

/**
 * Hook that provides dual currency conversion for display purposes.
 * Returns a formatter that converts base-currency amounts to the selected
 * secondary currency, or disabled state if dual currency is off.
 */
export function useDualCurrency() {
  const { data: settings = [] } = useBusinessSettings();
  const baseCurrency = settings.find((s) => s.key === "currency")?.value || "EUR";
  const dualEnabled = settings.find((s) => s.key === "dual_currency_enabled")?.value === "true";
  const dualCurrencyCode = settings.find((s) => s.key === "dual_currency_code")?.value || "";

  if (!dualEnabled || !dualCurrencyCode || dualCurrencyCode === baseCurrency) {
    return { showDual: false, formatDual: () => "", dualCurrencyCode: "" };
  }

  // Get exchange rate from tenant settings or use defaults
  const rateSetting = settings.find((s) => s.key === `exchange_rate_${dualCurrencyCode}`);
  const DEFAULT_RATES: Record<string, number> = { USD: 1, EUR: 0.92, XCG: 1.79 };

  let dualRate: number;
  if (rateSetting) {
    const parsed = parseFloat(rateSetting.value);
    dualRate = !isNaN(parsed) && parsed > 0 ? parsed : getDefaultRate(baseCurrency, dualCurrencyCode);
  } else {
    dualRate = getDefaultRate(baseCurrency, dualCurrencyCode);
  }

  function getDefaultRate(from: string, to: string): number {
    const fromToUsd = DEFAULT_RATES[from] || 1;
    const toToUsd = DEFAULT_RATES[to] || 1;
    return toToUsd / fromToUsd;
  }

  const formatDual = (amount: number): string => {
    return formatCurrency(amount * dualRate, dualCurrencyCode);
  };

  return { showDual: true, formatDual, dualCurrencyCode };
}
