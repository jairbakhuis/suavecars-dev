import { createContext, useContext, useState, useCallback, ReactNode } from "react";

interface DisplayCurrencyContextValue {
  displayCurrency: string;
  setDisplayCurrency: (code: string) => void;
}

const DisplayCurrencyContext = createContext<DisplayCurrencyContextValue | null>(null);

const STORAGE_KEY = "display-currency";

export function DisplayCurrencyProvider({ children }: { children: ReactNode }) {
  const [displayCurrency, setDisplayCurrencyState] = useState(() => {
    try {
      return sessionStorage.getItem(STORAGE_KEY) || "";
    } catch {
      return "";
    }
  });

  const setDisplayCurrency = useCallback((code: string) => {
    setDisplayCurrencyState(code);
    try {
      sessionStorage.setItem(STORAGE_KEY, code);
    } catch {
      // ignore
    }
  }, []);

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
