import { format } from "date-fns";
import { CalendarIcon, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAnalyticsContext, DatePreset, Granularity } from "@/contexts/AnalyticsContext";
import { cn } from "@/lib/utils";

const PRESETS: { value: DatePreset; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last7", label: "Last 7 days" },
  { value: "last30", label: "Last 30 days" },
  { value: "thisMonth", label: "This month" },
  { value: "lastMonth", label: "Last month" },
  { value: "thisQuarter", label: "This quarter" },
  { value: "thisYear", label: "This year" },
];

export function AnalyticsControls() {
  const {
    dateRange, preset, compareEnabled, granularity,
    setPreset, setCustomRange, setCompareEnabled, setGranularity, exportFn,
  } = useAnalyticsContext();

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b bg-background/95 backdrop-blur pb-4">
      <div className="flex flex-wrap items-center gap-2">
        {/* Preset buttons */}
        <div className="flex flex-wrap gap-1">
          {PRESETS.map((p) => (
            <Button
              key={p.value}
              variant={preset === p.value ? "default" : "outline"}
              size="sm"
              className="h-7 text-xs"
              onClick={() => setPreset(p.value)}
            >
              {p.label}
            </Button>
          ))}
        </div>

        {/* Custom date range */}
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant={preset === "custom" ? "default" : "outline"}
              size="sm"
              className="h-7 text-xs gap-1"
            >
              <CalendarIcon className="h-3 w-3" />
              {preset === "custom"
                ? `${format(dateRange.from, "MMM dd")} – ${format(dateRange.to, "MMM dd")}`
                : "Custom"}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="range"
              selected={{ from: dateRange.from, to: dateRange.to }}
              onSelect={(range) => {
                if (range?.from && range?.to) setCustomRange(range.from, range.to);
              }}
              numberOfMonths={2}
              className={cn("p-3 pointer-events-auto")}
            />
          </PopoverContent>
        </Popover>

        {/* Separator */}
        <div className="hidden sm:block h-5 w-px bg-border" />

        {/* Compare toggle */}
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
          <Checkbox
            checked={compareEnabled}
            onCheckedChange={(checked) => setCompareEnabled(!!checked)}
            className="h-3.5 w-3.5"
          />
          Compare
        </label>

        {/* Granularity */}
        <Select value={granularity} onValueChange={(v) => setGranularity(v as Granularity)}>
          <SelectTrigger className="h-7 w-24 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">Auto</SelectItem>
            <SelectItem value="daily">Daily</SelectItem>
            <SelectItem value="weekly">Weekly</SelectItem>
            <SelectItem value="monthly">Monthly</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Export */}
      <Button
        variant="outline"
        size="sm"
        className="h-7 text-xs gap-1"
        onClick={() => exportFn?.()}
        disabled={!exportFn}
      >
        <Download className="h-3 w-3" />
        Export CSV
      </Button>
    </div>
  );
}
