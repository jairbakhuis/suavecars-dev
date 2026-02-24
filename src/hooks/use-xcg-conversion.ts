import { useBusinessSettings } from "@/hooks/use-settings";
import { formatCurrency } from "@/hooks/use-currency";

/**
 * Hook that provides XCG conversion for display purposes.
 * Returns a formatter that converts base-currency amounts to XCG,
 * or null if base currency is already XCG.
 */
export function useXcgConversion() {
  const { data: settings = [] } = useBusinessSettings();
  const baseCurrency = settings.find((s) => s.key === "currency")?.value || "EUR";

  if (baseCurrency === "XCG") {
    return { showXcg: false, formatXcg: () => "" };
  }

  // Get XCG rate from tenant settings or use default
  const rateSetting = settings.find((s) => s.key === "exchange_rate_XCG");
  let xcgRate: number;
  if (rateSetting) {
    const parsed = parseFloat(rateSetting.value);
    xcgRate = !isNaN(parsed) && parsed > 0 ? parsed : 1.79;
  } else {
    xcgRate = 1.79; // default XCG rate
  }

  const formatXcg = (amount: number): string => {
    return formatCurrency(amount * xcgRate, "XCG");
  };

  return { showXcg: true, formatXcg };
}
