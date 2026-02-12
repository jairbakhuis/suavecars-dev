import { useBusinessSettings } from "@/hooks/use-settings";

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
 * Hook that provides currency formatting based on business settings
 */
export function useCurrency() {
  const { data: settings } = useBusinessSettings();
  const currencyCode = settings?.find((s) => s.key === "currency")?.value || "EUR";
  const config = getCurrencyConfig(currencyCode);

  return {
    currencyCode,
    currencySymbol: config.symbol,
    currencyName: config.name,
    config,
    format: (amount: number) => formatCurrency(amount, currencyCode),
    formatSimple: (amount: number) => formatCurrencySimple(amount, currencyCode),
  };
}

/**
 * Get the current currency code from settings array (for use outside React components)
 */
export function getCurrencyCodeFromSettings(settings: Array<{ key: string; value: string }> | undefined): string {
  return settings?.find((s) => s.key === "currency")?.value || "EUR";
}
