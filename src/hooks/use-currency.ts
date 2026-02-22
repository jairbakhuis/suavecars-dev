import { useBusinessSettings } from "@/hooks/use-settings";
import { useDisplayCurrency } from "@/contexts/DisplayCurrencyContext";

export interface CurrencyConfig {
  code: string;
  symbol: string;
  name: string;
  locale: string;
}

export const SUPPORTED_CURRENCIES: CurrencyConfig[] = [
  { code: "EUR", symbol: "€", name: "Euro", locale: "nl-NL" },
  { code: "USD", symbol: "$", name: "US Dollar", locale: "en-US" },
  { code: "XCG", symbol: "cg", name: "Caribbean Guilder (Curaçao/St. Maarten)", locale: "nl-CW" },
];

// Default exchange rates (relative to USD) used when tenant hasn't configured rates
const DEFAULT_RATES_TO_USD: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  XCG: 1.79,
};

/**
 * Get a fallback exchange rate from one currency to another using default USD-based rates.
 */
function getDefaultRate(from: string, to: string): number {
  const fromToUsd = DEFAULT_RATES_TO_USD[from];
  const toToUsd = DEFAULT_RATES_TO_USD[to];
  if (fromToUsd && toToUsd) {
    return toToUsd / fromToUsd;
  }
  return 1;
}

export function getCurrencyConfig(code: string): CurrencyConfig {
  return SUPPORTED_CURRENCIES.find((c) => c.code === code) || SUPPORTED_CURRENCIES[0];
}

export function formatCurrency(amount: number, currencyCode: string = "EUR"): string {
  const config = getCurrencyConfig(currencyCode);
  
  // XCG is not natively supported by Intl, so we format manually
  if (currencyCode === "XCG") {
    return `${config.symbol}${amount.toLocaleString("nl-NL", { 
      minimumFractionDigits: 2, 
      maximumFractionDigits: 2 
    })}`;
  }
  
  try {
    return new Intl.NumberFormat(config.locale, {
      style: "currency",
      currency: config.code,
    }).format(amount);
  } catch {
    // Fallback for unsupported currencies
    return `${config.symbol}${amount.toLocaleString("en-US", { 
      minimumFractionDigits: 2, 
      maximumFractionDigits: 2 
    })}`;
  }
}

/**
 * Simple currency symbol + formatted number (for PDFs and simple displays)
 */
export function formatCurrencySimple(amount: number, currencyCode: string = "EUR"): string {
  const config = getCurrencyConfig(currencyCode);
  return `${config.symbol}${amount.toFixed(2)}`;
}

/**
 * Hook that provides currency formatting based on business settings.
 * On public pages, if a display currency is selected via the currency switcher,
 * amounts are converted using the tenant's configured exchange rates.
 */
export function useCurrency() {
  const { data: settings } = useBusinessSettings();
  const baseCurrencyCode = settings?.find((s) => s.key === "currency")?.value || "EUR";
  
  // Use display currency context if available (public site)
  const displayCtx = useDisplayCurrency();
  const displayCurrencyCode = displayCtx?.displayCurrency || "";

  const effectiveCurrency = displayCurrencyCode || baseCurrencyCode;
  const config = getCurrencyConfig(effectiveCurrency);

  // Get exchange rate from base currency to display currency
  const getRate = (): number => {
    if (effectiveCurrency === baseCurrencyCode) return 1;
    const rateSetting = settings?.find((s) => s.key === `exchange_rate_${effectiveCurrency}`);
    if (rateSetting) {
      const rate = parseFloat(rateSetting.value);
      if (!isNaN(rate) && rate > 0) return rate;
    }
    // Fallback to default exchange rates when no tenant rate is configured
    return getDefaultRate(baseCurrencyCode, effectiveCurrency);
  };

  const rate = getRate();

  return {
    currencyCode: effectiveCurrency,
    baseCurrencyCode,
    currencySymbol: config.symbol,
    currencyName: config.name,
    config,
    format: (amount: number) => formatCurrency(amount * rate, effectiveCurrency),
    formatSimple: (amount: number) => formatCurrencySimple(amount * rate, effectiveCurrency),
    /** Format without conversion (always in base currency) */
    formatBase: (amount: number) => formatCurrency(amount, baseCurrencyCode),
  };
}

/**
 * Convert an amount from a foreign currency back to the base currency.
 * Uses tenant-configured exchange rates if available, otherwise falls back to defaults.
 * The exchange rate represents: 1 unit of base currency = rate units of foreign currency.
 * So to convert foreign -> base, we divide by the rate.
 */
export function convertToBaseCurrency(
  amount: number,
  fromCurrency: string,
  baseCurrency: string,
  settings?: Array<{ key: string; value: string }>
): number {
  if (fromCurrency === baseCurrency) return amount;

  // Look up the rate: base -> fromCurrency
  const rateSetting = settings?.find((s) => s.key === `exchange_rate_${fromCurrency}`);
  let rate: number;
  if (rateSetting) {
    const parsed = parseFloat(rateSetting.value);
    rate = !isNaN(parsed) && parsed > 0 ? parsed : getDefaultRate(baseCurrency, fromCurrency);
  } else {
    rate = getDefaultRate(baseCurrency, fromCurrency);
  }

  return amount / rate;
}

/**
 * Get the current currency code from settings array (for use outside React components)
 */
export function getCurrencyCodeFromSettings(settings: Array<{ key: string; value: string }> | undefined): string {
  return settings?.find((s) => s.key === "currency")?.value || "EUR";
}
