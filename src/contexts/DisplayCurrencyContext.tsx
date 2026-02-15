import { createContext, useContext, useState, ReactNode } from "react";

interface DisplayCurrencyContextValue {
  displayCurrency: string;
  setDisplayCurrency: (code: string) => void;
}

const DisplayCurrencyContext = createContext<DisplayCurrencyContextValue | null>(null);

export function DisplayCurrencyProvider({ children }: { children: ReactNode }) {
  const [displayCurrency, setDisplayCurrency] = useState("");

  return (
    <DisplayCurrencyContext.Provider value={{ displayCurrency, setDisplayCurrency }}>
      {children}
    </DisplayCurrencyContext.Provider>
  );
}

/**
 * Returns display currency context or null if not inside a provider.
 */
export function useDisplayCurrency() {
  return useContext(DisplayCurrencyContext);
}
