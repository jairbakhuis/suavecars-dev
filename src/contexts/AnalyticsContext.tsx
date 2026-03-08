import { createContext, useContext, useState, useCallback, ReactNode } from "react";
import {
  startOfDay, endOfDay, subDays, startOfMonth, endOfMonth, subMonths,
  startOfQuarter, startOfYear, differenceInDays,
} from "date-fns";

export type DatePreset = "today" | "yesterday" | "last7" | "last30" | "thisMonth" | "lastMonth" | "thisQuarter" | "thisYear" | "custom";
export type Granularity = "auto" | "daily" | "weekly" | "monthly";

export interface DateRange {
  from: Date;
  to: Date;
}

interface AnalyticsContextType {
  dateRange: DateRange;
  previousRange: DateRange;
  preset: DatePreset;
  compareEnabled: boolean;
  granularity: Granularity;
  effectiveGranularity: "daily" | "weekly" | "monthly";
  setPreset: (preset: DatePreset) => void;
  setCustomRange: (from: Date, to: Date) => void;
  setCompareEnabled: (enabled: boolean) => void;
  setGranularity: (g: Granularity) => void;
  exportFn: (() => void) | null;
  setExportFn: (fn: (() => void) | null) => void;
}

function getPresetRange(preset: DatePreset): DateRange {
  const now = new Date();
  switch (preset) {
    case "today": return { from: startOfDay(now), to: endOfDay(now) };
    case "yesterday": { const y = subDays(now, 1); return { from: startOfDay(y), to: endOfDay(y) }; }
    case "last7": return { from: startOfDay(subDays(now, 6)), to: endOfDay(now) };
    case "last30": return { from: startOfDay(subDays(now, 29)), to: endOfDay(now) };
    case "thisMonth": return { from: startOfMonth(now), to: endOfDay(now) };
    case "lastMonth": { const lm = subMonths(now, 1); return { from: startOfMonth(lm), to: endOfMonth(lm) }; }
    case "thisQuarter": return { from: startOfQuarter(now), to: endOfDay(now) };
    case "thisYear": return { from: startOfYear(now), to: endOfDay(now) };
    default: return { from: startOfDay(subDays(now, 29)), to: endOfDay(now) };
  }
}

function getPreviousRange(range: DateRange): DateRange {
  const diff = range.to.getTime() - range.from.getTime();
  return {
    from: new Date(range.from.getTime() - diff - 1),
    to: new Date(range.from.getTime() - 1),
  };
}

function resolveGranularity(granularity: Granularity, range: DateRange): "daily" | "weekly" | "monthly" {
  if (granularity !== "auto") return granularity;
  const days = differenceInDays(range.to, range.from);
  if (days <= 31) return "daily";
  if (days <= 90) return "weekly";
  return "monthly";
}

const AnalyticsContext = createContext<AnalyticsContextType | null>(null);

export function useAnalyticsContext() {
  const ctx = useContext(AnalyticsContext);
  if (!ctx) throw new Error("useAnalyticsContext must be used within AnalyticsProvider");
  return ctx;
}

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  const [preset, setPresetState] = useState<DatePreset>("last30");
  const [dateRange, setDateRange] = useState<DateRange>(getPresetRange("last30"));
  const [compareEnabled, setCompareEnabled] = useState(false);
  const [granularity, setGranularity] = useState<Granularity>("auto");
  const [exportFn, setExportFnState] = useState<(() => void) | null>(null);

  const previousRange = getPreviousRange(dateRange);
  const effectiveGranularity = resolveGranularity(granularity, dateRange);

  const setPreset = useCallback((p: DatePreset) => {
    setPresetState(p);
    if (p !== "custom") setDateRange(getPresetRange(p));
  }, []);

  const setCustomRange = useCallback((from: Date, to: Date) => {
    setPresetState("custom");
    setDateRange({ from: startOfDay(from), to: endOfDay(to) });
  }, []);

  const setExportFn = useCallback((fn: (() => void) | null) => {
    setExportFnState(() => fn);
  }, []);

  return (
    <AnalyticsContext.Provider value={{
      dateRange, previousRange, preset, compareEnabled, granularity, effectiveGranularity,
      setPreset, setCustomRange, setCompareEnabled, setGranularity, exportFn, setExportFn,
    }}>
      {children}
    </AnalyticsContext.Provider>
  );
}
