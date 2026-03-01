import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useBasePath } from "@/hooks/use-base-path";
import { format, addDays, differenceInDays } from "date-fns";
import { Calendar as CalendarIcon, MapPin, Search, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DayPicker, DateRange } from "react-day-picker";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { usePublicLocations } from "@/hooks/use-public-data";
import { TimeSelect } from "@/components/booking/TimeSelect";
import { useTranslation } from "react-i18next";
import { useBusinessSettings } from "@/hooks/use-settings";
import { buttonVariants } from "@/components/ui/button";

interface BookingSearchFormProps {
  className?: string;
  variant?: "hero" | "compact";
}

export function BookingSearchForm({ className, variant = "hero" }: BookingSearchFormProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const basePath = useBasePath();
  const { data: locations } = usePublicLocations();
  const { data: settings = [] } = useBusinessSettings();
  const minReservationDays = parseInt(settings.find((s) => s.key === "min_reservation_days")?.value || "1");

  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [pickupTime, setPickupTime] = useState<string>("09:00");
  const [returnTime, setReturnTime] = useState<string>("09:00");
  const [pickupLocation, setPickupLocation] = useState<string>("");
  const [returnLocation, setReturnLocation] = useState<string>("");
  const [differentReturnLocation, setDifferentReturnLocation] = useState(false);
  const [pickupLocationDetails, setPickupLocationDetails] = useState<string>("");
  const [calendarOpen, setCalendarOpen] = useState(false);

  // Pre-fill with first location when locations load
  useEffect(() => {
    if (locations && locations.length > 0 && !pickupLocation) {
      setPickupLocation(locations[0].id);
      setReturnLocation(locations[0].id);
    }
  }, [locations]);

  useEffect(() => {
    if (!differentReturnLocation && pickupLocation) {
      setReturnLocation(pickupLocation);
    }
  }, [pickupLocation, differentReturnLocation]);

  const showReturnToggle = locations && locations.length >= 2;
  const effectiveReturnLocation = differentReturnLocation ? returnLocation : pickupLocation;
  const selectedReturnLocationData = locations?.find((l) => l.id === effectiveReturnLocation);
  const showAddressInput = selectedReturnLocationData?.requires_customer_address;

  const daysSelected = dateRange?.from && dateRange?.to
    ? differenceInDays(dateRange.to, dateRange.from) + 1
    : 0;

  const handleSearch = () => {
    const params = new URLSearchParams();
    if (dateRange?.from) params.set("pickup", dateRange.from.toISOString());
    if (dateRange?.to) params.set("return", dateRange.to.toISOString());
    if (pickupTime) params.set("pickupTime", pickupTime);
    if (returnTime) params.set("returnTime", returnTime);
    if (pickupLocation) params.set("location", pickupLocation);
    if (effectiveReturnLocation) params.set("returnLocation", effectiveReturnLocation);
    if (pickupLocationDetails) params.set("locationDetails", pickupLocationDetails);
    navigate(`${basePath}/vehicles?${params.toString()}`);
  };

  const calendarPopover = (
    <Popover open={calendarOpen} onOpenChange={(open) => {
      if (!open && dateRange?.from && !dateRange?.to) return;
      setCalendarOpen(open);
    }}>
      <PopoverTrigger asChild>
        <button className="w-full lg:w-auto flex-1 min-w-0 flex items-center gap-1.5 px-3 h-12 hover:bg-muted/40 transition-colors text-left rounded-lg">
          <span className={cn("text-sm", !dateRange?.from && "text-muted-foreground")}>
            {dateRange?.from
              ? format(dateRange.from, "EEE M/d")
              : t("booking.searchForm.pickupDate")}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start" sideOffset={4} onInteractOutside={(e) => {
        if (dateRange?.from && !dateRange?.to) e.preventDefault();
      }}>
        <DayPicker
          mode="range"
          selected={dateRange}
          onSelect={(range) => {
            if (!range?.from) { setDateRange(undefined); return; }
            if (range.to) {
              const selectedDays = differenceInDays(range.to, range.from) + 1;
              if (selectedDays < minReservationDays) {
                const adjustedTo = addDays(range.from, Math.max(minReservationDays - 1, 0));
                setDateRange({ from: range.from, to: adjustedTo });
                setTimeout(() => setCalendarOpen(false), 200);
                return;
              }
              setDateRange(range);
              setTimeout(() => setCalendarOpen(false), 200);
              return;
            }
            setDateRange({ from: range.from, to: undefined });
          }}
          numberOfMonths={2}
          fromDate={new Date()}
          showOutsideDays={false}
          className="p-3 pointer-events-auto"
          classNames={{
            months: "flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0",
            month: "space-y-4",
            caption: "flex justify-center pt-1 relative items-center",
            caption_label: "text-sm font-medium",
            nav: "space-x-1 flex items-center",
            nav_button: cn(buttonVariants({ variant: "outline" }), "h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100"),
            nav_button_previous: "absolute left-1",
            nav_button_next: "absolute right-1",
            table: "w-full border-collapse space-y-1",
            head_row: "flex",
            head_cell: "text-muted-foreground rounded-md w-9 font-normal text-[0.8rem]",
            row: "flex w-full mt-2",
            cell: "h-9 w-9 text-center text-sm p-0 relative [&:has([aria-selected].day-range-end)]:rounded-r-md [&:has([aria-selected].day-outside)]:bg-primary/20 [&:has([aria-selected])]:bg-primary/20 first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md focus-within:relative focus-within:z-20",
            day: cn(buttonVariants({ variant: "ghost" }), "h-9 w-9 p-0 font-normal aria-selected:opacity-100 rounded-md"),
            day_range_end: "day-range-end rounded-md",
            day_range_start: "day-range-start rounded-md",
            day_selected: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground rounded-md",
            day_today: "border border-muted-foreground/40 font-bold",
            day_outside: "day-outside text-muted-foreground opacity-50 aria-selected:bg-primary/20 aria-selected:text-muted-foreground aria-selected:opacity-30",
            day_disabled: "text-muted-foreground opacity-50",
            day_range_middle: "aria-selected:bg-primary/20 aria-selected:text-foreground rounded-none",
            day_hidden: "invisible",
          }}
        />
        {/* Time selectors inside popover */}
        <div className="px-4 pb-2 flex items-center gap-4 border-t pt-3">
          <div className="flex items-center gap-2 flex-1">
            <span className="text-xs text-muted-foreground whitespace-nowrap">{t("booking.searchForm.pickupTime")}</span>
            <TimeSelect value={pickupTime} onChange={setPickupTime} placeholder={t("booking.searchForm.time")} hideIcon className="h-8 border shadow-none text-sm flex-1" />
          </div>
          <div className="flex items-center gap-2 flex-1">
            <span className="text-xs text-muted-foreground whitespace-nowrap">{t("booking.searchForm.returnTime")}</span>
            <TimeSelect value={returnTime} onChange={setReturnTime} placeholder={t("booking.searchForm.time")} hideIcon className="h-8 border shadow-none text-sm flex-1" />
          </div>
        </div>
        <div className="px-4 pb-3 pt-1 flex items-center justify-between">
          {daysSelected > 0 && (
            <span className="text-sm text-muted-foreground">
              {t("booking.searchForm.daysSelected", { count: daysSelected })}
            </span>
          )}
          {dateRange?.from && (
            <Button variant="ghost" size="sm" className="text-xs h-7 ml-auto" onClick={() => setDateRange(undefined)}>
              {t("common.clear", "Clear")}
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );

  return (
    <div className={cn("w-full", className)}>
      {/* Return location toggle above bar - show when 2+ locations */}
      {showReturnToggle && (
        <div className="flex gap-1 mb-2 ml-1">
          <button
            onClick={() => { setDifferentReturnLocation(false); setReturnLocation(pickupLocation); }}
            className={cn(
              "text-sm px-3 py-1.5 rounded-md transition-colors",
              !differentReturnLocation ? "text-foreground font-medium border-b-2 border-primary" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t("booking.searchForm.sameDropOff", "Same drop-off")}
          </button>
          <button
            onClick={() => setDifferentReturnLocation(true)}
            className={cn(
              "text-sm px-3 py-1.5 rounded-md transition-colors",
              differentReturnLocation ? "text-foreground font-medium border-b-2 border-primary" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t("booking.searchForm.differentDropOff", "Different drop-off")}
          </button>
        </div>
      )}

      {/* Main bar */}
      <div className="rounded-2xl bg-card shadow-md border overflow-hidden">
        {/* Desktop: single row */}
        <div className="hidden lg:flex items-stretch p-1">
          {/* Location */}
          <div className="flex-[2.5] min-w-0">
            <Select value={pickupLocation} onValueChange={(val) => {
              setPickupLocation(val);
              if (!differentReturnLocation) setReturnLocation(val);
            }}>
              <SelectTrigger className="w-full h-12 border-0 shadow-none bg-transparent px-4 focus:ring-0">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <SelectValue placeholder={t("booking.searchForm.anyLocation")} />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">{t("booking.searchForm.anyLocation")}</SelectItem>
                {locations?.map((location) => (
                  <SelectItem key={location.id} value={location.id}>
                    {location.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {differentReturnLocation && (
            <>
              <div className="w-px bg-border self-stretch my-2.5" />
              <div className="flex-[2] min-w-0">
                <Select value={returnLocation} onValueChange={setReturnLocation}>
                  <SelectTrigger className="w-full h-12 border-0 shadow-none bg-transparent px-4 focus:ring-0">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <SelectValue placeholder={t("booking.searchForm.returnLocation")} />
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    {locations?.map((location) => (
                      <SelectItem key={location.id} value={location.id}>
                        {location.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          )}

          <div className="w-px bg-border self-stretch my-2.5" />

          {/* Pickup Date */}
          {calendarPopover}

          {/* Pickup Time */}
          <div className="flex-shrink-0">
            <TimeSelect value={pickupTime} onChange={setPickupTime} placeholder={t("booking.searchForm.time")} hideIcon className="h-12 border-0 shadow-none bg-transparent px-2 focus:ring-0 text-sm w-[80px]" />
          </div>

          {/* Dash */}
          <div className="flex items-center px-1 text-muted-foreground">–</div>

          {/* Return Date */}
          <button
            className="flex items-center px-3 h-12 hover:bg-muted/40 transition-colors text-left rounded-lg"
            onClick={() => setCalendarOpen(true)}
          >
            <span className={cn("text-sm whitespace-nowrap", !dateRange?.to && "text-muted-foreground")}>
              {dateRange?.to ? format(dateRange.to, "EEE M/d") : t("booking.searchForm.returnDate")}
            </span>
          </button>

          {/* Return Time */}
          <div className="flex-shrink-0">
            <TimeSelect value={returnTime} onChange={setReturnTime} placeholder={t("booking.searchForm.time")} hideIcon className="h-12 border-0 shadow-none bg-transparent px-2 focus:ring-0 text-sm w-[80px]" />
          </div>

          {/* Search Button */}
          <Button
            onClick={handleSearch}
            className="h-10 w-10 rounded-xl shrink-0 p-0 m-1 hover:opacity-90"
            style={{
              backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
              color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
            }}
          >
            <Search className="h-4 w-4" />
          </Button>
        </div>

        {/* Mobile: stacked layout */}
        <div className="flex lg:hidden flex-col">
          {/* Location */}
          <div className="px-1 pt-1">
            <Select value={pickupLocation} onValueChange={(val) => {
              setPickupLocation(val);
              if (!differentReturnLocation) setReturnLocation(val);
            }}>
              <SelectTrigger className="w-full h-12 border-0 shadow-none bg-transparent px-3 focus:ring-0">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <SelectValue placeholder={t("booking.searchForm.anyLocation")} />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">{t("booking.searchForm.anyLocation")}</SelectItem>
                {locations?.map((location) => (
                  <SelectItem key={location.id} value={location.id}>
                    {location.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {differentReturnLocation && (
            <div className="px-1">
              <div className="h-px bg-border mx-3" />
              <Select value={returnLocation} onValueChange={setReturnLocation}>
                <SelectTrigger className="w-full h-12 border-0 shadow-none bg-transparent px-3 focus:ring-0">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <SelectValue placeholder={t("booking.searchForm.returnLocation")} />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  {locations?.map((location) => (
                    <SelectItem key={location.id} value={location.id}>
                      {location.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="h-px bg-border mx-4" />

          {/* Dates + times row with popover */}
          <div className="px-1">
            <Popover open={calendarOpen} onOpenChange={(open) => {
              if (!open && dateRange?.from && !dateRange?.to) return;
              setCalendarOpen(open);
            }}>
              <PopoverTrigger asChild>
                <button className="w-full flex items-center px-3 h-12 hover:bg-muted/40 transition-colors text-left rounded-lg">
                  <span className={cn("text-sm", !dateRange?.from && "text-muted-foreground")}>
                    {dateRange?.from && dateRange?.to
                      ? `${format(dateRange.from, "EEE M/d")}  ${pickupTime}  –  ${format(dateRange.to, "EEE M/d")}  ${returnTime}`
                      : dateRange?.from
                        ? `${format(dateRange.from, "EEE M/d")}  ${pickupTime}  – ...`
                        : t("booking.searchForm.selectDates")}
                  </span>
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start" sideOffset={4} onInteractOutside={(e) => {
                if (dateRange?.from && !dateRange?.to) e.preventDefault();
              }}>
                <DayPicker
                  mode="range"
                  selected={dateRange}
                  onSelect={(range) => {
                    if (!range?.from) { setDateRange(undefined); return; }
                    if (range.to) {
                      const selectedDays = differenceInDays(range.to, range.from) + 1;
                      if (selectedDays < minReservationDays) {
                        const adjustedTo = addDays(range.from, Math.max(minReservationDays - 1, 0));
                        setDateRange({ from: range.from, to: adjustedTo });
                        setTimeout(() => setCalendarOpen(false), 200);
                        return;
                      }
                      setDateRange(range);
                      setTimeout(() => setCalendarOpen(false), 200);
                      return;
                    }
                    setDateRange({ from: range.from, to: undefined });
                  }}
                  numberOfMonths={1}
                  fromDate={new Date()}
                  showOutsideDays={false}
                  className="p-3 pointer-events-auto"
                  classNames={{
                    months: "flex flex-col",
                    month: "space-y-4",
                    caption: "flex justify-center pt-1 relative items-center",
                    caption_label: "text-sm font-medium",
                    nav: "space-x-1 flex items-center",
                    nav_button: cn(buttonVariants({ variant: "outline" }), "h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100"),
                    nav_button_previous: "absolute left-1",
                    nav_button_next: "absolute right-1",
                    table: "w-full border-collapse space-y-1",
                    head_row: "flex",
                    head_cell: "text-muted-foreground rounded-md w-9 font-normal text-[0.8rem]",
                    row: "flex w-full mt-2",
                    cell: "h-9 w-9 text-center text-sm p-0 relative [&:has([aria-selected].day-range-end)]:rounded-r-md [&:has([aria-selected].day-outside)]:bg-primary/20 [&:has([aria-selected])]:bg-primary/20 first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md focus-within:relative focus-within:z-20",
                    day: cn(buttonVariants({ variant: "ghost" }), "h-9 w-9 p-0 font-normal aria-selected:opacity-100 rounded-md"),
                    day_range_end: "day-range-end rounded-md",
                    day_range_start: "day-range-start rounded-md",
                    day_selected: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground rounded-md",
                    day_today: "border border-muted-foreground/40 font-bold",
                    day_outside: "day-outside text-muted-foreground opacity-50 aria-selected:bg-primary/20 aria-selected:text-muted-foreground aria-selected:opacity-30",
                    day_disabled: "text-muted-foreground opacity-50",
                    day_range_middle: "aria-selected:bg-primary/20 aria-selected:text-foreground rounded-none",
                    day_hidden: "invisible",
                  }}
                />
                <div className="px-4 pb-2 flex items-center gap-4 border-t pt-3">
                  <div className="flex items-center gap-2 flex-1">
                    <span className="text-xs text-muted-foreground whitespace-nowrap">{t("booking.searchForm.pickupTime")}</span>
                    <TimeSelect value={pickupTime} onChange={setPickupTime} placeholder={t("booking.searchForm.time")} hideIcon className="h-8 border shadow-none text-sm flex-1" />
                  </div>
                  <div className="flex items-center gap-2 flex-1">
                    <span className="text-xs text-muted-foreground whitespace-nowrap">{t("booking.searchForm.returnTime")}</span>
                    <TimeSelect value={returnTime} onChange={setReturnTime} placeholder={t("booking.searchForm.time")} hideIcon className="h-8 border shadow-none text-sm flex-1" />
                  </div>
                </div>
                <div className="px-4 pb-3 pt-1 flex items-center justify-between">
                  {daysSelected > 0 && (
                    <span className="text-sm text-muted-foreground">
                      {t("booking.searchForm.daysSelected", { count: daysSelected })}
                    </span>
                  )}
                  {dateRange?.from && (
                    <Button variant="ghost" size="sm" className="text-xs h-7 ml-auto" onClick={() => setDateRange(undefined)}>
                      {t("common.clear", "Clear")}
                    </Button>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* Search button full width */}
          <div className="p-2 pt-1">
            <Button
              onClick={handleSearch}
              className="w-full h-11 rounded-xl hover:opacity-90"
              style={{
                backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
                color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
              }}
            >
              <Search className="h-4 w-4 mr-2" />
              {t("booking.searchForm.searchCars")}
            </Button>
          </div>
        </div>
      </div>

      {/* Address input if needed */}
      {showAddressInput && (
        <div className="mt-2 px-2">
          <Input
            placeholder={`${selectedReturnLocationData?.name} — ${t("booking.searchForm.enterLocation")}`}
            value={pickupLocationDetails}
            onChange={(e) => setPickupLocationDetails(e.target.value)}
            className="max-w-md"
          />
        </div>
      )}
    </div>
  );
}