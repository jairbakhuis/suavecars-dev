import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useBasePath } from "@/hooks/use-base-path";
import { format, addDays, differenceInDays, isSameDay } from "date-fns";
import { toLocalDateString } from "@/lib/date-time-utils";
import { Calendar as CalendarIcon, MapPin, Search, Clock } from "lucide-react";
import { toast } from "sonner";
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
import { SelfPickupAddressSelector } from "@/components/booking/SelfPickupAddressSelector";
import { TimeSelect } from "@/components/booking/TimeSelect";
import { useTranslation } from "react-i18next";
import { useBusinessSettings } from "@/hooks/use-settings";
import { buttonVariants } from "@/components/ui/button";
import { usePublicFleetBlockedDates } from "@/hooks/use-fleet-blocked-dates";
import { CalendarBlockedLegend } from "@/components/booking/CalendarBlockedLegend";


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
  const minReservationDays = parseInt(settings.find((s) => s.key === "min_reservation_days")?.value || "0");

  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [pickupTime, setPickupTime] = useState<string>("09:00");
  const [returnTime, setReturnTime] = useState<string>("09:00");
  const [pickupLocation, setPickupLocation] = useState<string>("");
  const [returnLocation, setReturnLocation] = useState<string>("");
  const [differentReturnLocation, setDifferentReturnLocation] = useState(false);
  const [pickupLocationDetails, setPickupLocationDetails] = useState<string>("");
  const [desktopCalendarOpen, setDesktopCalendarOpen] = useState(false);
  const [mobileCalendarOpen, setMobileCalendarOpen] = useState<boolean>(false);
  const [calendarViewMonth, setCalendarViewMonth] = useState<Date>(new Date());

  const { data: blockedDates = [] } = usePublicFleetBlockedDates(calendarViewMonth);

  const isDateBlocked = (date: Date) => {
    return blockedDates.some((d) => isSameDay(d, date));
  };

  /**
   * Compute the first blocked date AFTER the selected start date.
   * Once a start is picked (and no end yet), we disable everything
   * from that first blocked date onward so the user can't span gaps.
   */
  const getMaxSelectableDate = (): Date | undefined => {
    if (!dateRange?.from || dateRange?.to) return undefined;
    const from = dateRange.from;
    const sorted = [...blockedDates]
      .filter((d) => d > from)
      .sort((a, b) => a.getTime() - b.getTime());
    return sorted.length > 0 ? sorted[0] : undefined;
  };

  const maxDate = getMaxSelectableDate();

  /**
   * Check if a date has enough consecutive available days after it
   * to satisfy the minimum rental duration requirement.
   */
  const hasEnoughConsecutiveDays = (date: Date, minDays: number): boolean => {
    if (minDays <= 1) return true;
    for (let i = 1; i <= minDays; i++) {
      const checkDate = addDays(date, i);
      if (isDateBlocked(checkDate)) return false;
    }
    return true;
  };

  const disabledMatcher = (date: Date): boolean => {
    // Always disable past dates
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (date < today) return true;
    // Disable blocked dates
    if (isDateBlocked(date)) return true;
    // When picking end date, disable everything from first blocked date onward
    if (maxDate && date >= maxDate) return true;
    // When picking end date, disable dates too close to start (minimum rental days)
    if (dateRange?.from && !dateRange?.to && minReservationDays > 0) {
      const minEndDate = addDays(dateRange.from, minReservationDays);
      if (date > dateRange.from && date < minEndDate) return true;
    }
    // When picking start date, check minimum rental days feasibility
    if (!dateRange?.from || dateRange?.to) {
      if (minReservationDays > 0 && !hasEnoughConsecutiveDays(date, minReservationDays)) return true;
    }
    return false;
  };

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
  const selectedPickupLocationData = locations?.find((l) => l.id === pickupLocation);
  const effectiveReturnLocation = differentReturnLocation ? returnLocation : pickupLocation;
  const selectedReturnLocationData = locations?.find((l) => l.id === effectiveReturnLocation);
  const showPickupAddressInput = selectedPickupLocationData?.requires_customer_address && !selectedPickupLocationData?.is_self_pickup;
  const showReturnAddressInput = differentReturnLocation && selectedReturnLocationData?.requires_customer_address && !selectedReturnLocationData?.is_self_pickup;
  const showAddressInput = showPickupAddressInput || showReturnAddressInput;
  const isSelfPickup = selectedPickupLocationData?.is_self_pickup;
  const selfPickupAddresses = (Array.isArray(selectedPickupLocationData?.self_pickup_addresses) ? selectedPickupLocationData.self_pickup_addresses : []) as { label: string; address: string }[];

  const daysSelected = dateRange?.from && dateRange?.to
    ? differenceInDays(dateRange.to, dateRange.from)
    : 0;

  const selfPickupAddressMissing = isSelfPickup && selfPickupAddresses.length > 1 && !pickupLocationDetails.trim();
  const canSearch = !!(dateRange?.from && dateRange?.to && (!showAddressInput || pickupLocationDetails.trim()) && !selfPickupAddressMissing);

  const handleSearch = () => {
    if (!canSearch) return;

    // Validate pickup date+time is not in the past
    if (dateRange?.from && pickupTime) {
      const [h, m] = pickupTime.split(":").map(Number);
      const pickupDateTime = new Date(dateRange.from);
      pickupDateTime.setHours(h, m, 0, 0);
      if (pickupDateTime.getTime() < Date.now()) {
        toast.error(t("public.checkout.pickupTimeInPast", "The selected pickup date and time has already passed. Please choose a future time."));
        return;
      }
    }

    // For same-day bookings, validate return time is at least 1 hour after pickup
    if (dateRange?.from && dateRange?.to && isSameDay(dateRange.from, dateRange.to)) {
      const [pH, pM] = pickupTime.split(":").map(Number);
      const [rH, rM] = returnTime.split(":").map(Number);
      if ((rH * 60 + rM) - (pH * 60 + pM) < 60) {
        toast.error("For same-day rentals, the return time must be at least 1 hour after pickup time.");
        return;
      }
    }

    const params = new URLSearchParams();
    if (dateRange?.from) params.set("pickup", toLocalDateString(dateRange.from));
    if (dateRange?.to) params.set("return", toLocalDateString(dateRange.to));
    if (pickupTime) params.set("pickupTime", pickupTime);
    if (returnTime) params.set("returnTime", returnTime);
    if (pickupLocation) params.set("location", pickupLocation);
    if (effectiveReturnLocation) params.set("returnLocation", effectiveReturnLocation);
    if (pickupLocationDetails) params.set("locationDetails", pickupLocationDetails);
    navigate(`${basePath}/vehicles?${params.toString()}`);
  };

  const calendarContent = (
    <>
      <DayPicker
        mode="range"
        defaultMonth={dateRange?.from || new Date()}
        selected={dateRange}
        onSelect={(range) => {
          if (!range?.from) {
            // When user clicks the same start date again, treat as same-day booking
            if (dateRange?.from && !dateRange?.to) {
              setDateRange({ from: dateRange.from, to: dateRange.from });
              setTimeout(() => {
                setDesktopCalendarOpen(false);
                setMobileCalendarOpen(false);
              }, 200);
              return;
            }
            setDateRange(undefined);
            return;
          }
          if (range.to) {
            // Check if any blocked date falls within the range
            const hasBlockedInRange = blockedDates.some((bd) => bd >= range.from! && bd <= range.to!);
            if (hasBlockedInRange) {
              setDateRange({ from: range.from, to: undefined });
              return;
            }
            const selectedDays = differenceInDays(range.to, range.from);
            if (selectedDays < minReservationDays) {
              toast.error(t("booking.searchForm.minDaysError", { count: minReservationDays, defaultValue: `Minimum rental duration is ${minReservationDays} day${minReservationDays > 1 ? "s" : ""}. Please select a longer period.` }));
              setDateRange({ from: range.from, to: undefined });
              return;
            }
            setDateRange(range);
            setTimeout(() => {
              setDesktopCalendarOpen(false);
              setMobileCalendarOpen(false);
            }, 200);
            return;
          }
          setDateRange({ from: range.from, to: undefined });
        }}
        numberOfMonths={typeof window !== 'undefined' && window.innerWidth >= 1024 ? 2 : 1}
        fromDate={new Date()}
        onMonthChange={setCalendarViewMonth}
        disabled={disabledMatcher}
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
      {blockedDates.length > 0 && (
        <div className="px-4 pb-1">
          <CalendarBlockedLegend />
        </div>
      )}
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
        <div className="flex items-center gap-3">
          {daysSelected > 0 && (
            <span className="text-sm text-muted-foreground">
              {t("booking.searchForm.daysSelected", { count: daysSelected })}
            </span>
          )}
          {minReservationDays > 1 && daysSelected === 0 && (
            <span className="text-xs text-muted-foreground">
              {t("booking.searchForm.minDaysNote", { count: minReservationDays, defaultValue: `Min. ${minReservationDays} days` })}
            </span>
          )}
        </div>
        {dateRange?.from && (
          <Button variant="ghost" size="sm" className="text-xs h-7 ml-auto" onClick={() => setDateRange(undefined)}>
            {t("common.clear", "Clear")}
          </Button>
        )}
      </div>
    </>
  );

  return (
    <div className={cn("w-full", className)}>
      {/* Return location toggle above bar - show when 2+ locations */}
      {showReturnToggle && (
        <div className="flex gap-2 mb-2 ml-1">
          <button
            onClick={() => { setDifferentReturnLocation(false); setReturnLocation(pickupLocation); }}
            className={cn(
              "inline-flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-full border transition-all",
              !differentReturnLocation
                ? "bg-primary text-primary-foreground border-primary shadow-md"
                : "bg-card text-muted-foreground border-border shadow-sm hover:shadow-md hover:text-foreground"
            )}
          >
            <MapPin className="h-3.5 w-3.5" />
            {t("booking.searchForm.sameDropOff", "Same drop-off")}
          </button>
          <button
            onClick={() => setDifferentReturnLocation(true)}
            className={cn(
              "inline-flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-full border transition-all",
              differentReturnLocation
                ? "bg-primary text-primary-foreground border-primary shadow-md"
                : "bg-card text-muted-foreground border-border shadow-sm hover:shadow-md hover:text-foreground"
            )}
          >
            <MapPin className="h-3.5 w-3.5" />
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
          <Popover open={desktopCalendarOpen} onOpenChange={(open) => {
            if (!open && dateRange?.from && !dateRange?.to) return;
            setDesktopCalendarOpen(open);
          }}>
            <PopoverTrigger asChild>
              <button
                className="flex-1 min-w-0 flex items-center gap-1.5 px-3 h-12 hover:bg-muted/40 transition-colors text-left rounded-lg"
              >
                <span className={cn("text-sm", !dateRange?.from && "text-muted-foreground")}>
                  {dateRange?.from
                    ? format(dateRange.from, "EEE M/d")
                    : t("booking.searchForm.pickupDate")}
                </span>
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0 z-50 pointer-events-auto" align="start" sideOffset={4} onInteractOutside={(e) => {
              if (dateRange?.from && !dateRange?.to) e.preventDefault();
            }}>
              {calendarContent}
            </PopoverContent>
          </Popover>

          {/* Pickup Time */}
          <div className="flex-shrink-0">
            <TimeSelect value={pickupTime} onChange={setPickupTime} placeholder={t("booking.searchForm.time")} hideIcon className="h-12 border-0 shadow-none bg-transparent px-2 focus:ring-0 text-sm w-[80px]" />
          </div>

          {/* Dash */}
          <div className="flex items-center px-1 text-muted-foreground">–</div>

          {/* Return Date */}
          <button
            className="flex items-center px-3 h-12 hover:bg-muted/40 transition-colors text-left rounded-lg"
            onClick={() => setDesktopCalendarOpen(true)}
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
            disabled={!canSearch}
            aria-label={t("booking.searchForm.search", "Search")}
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

          {/* Dates + times row - trigger button */}
          <div className="px-1">
            <Popover open={mobileCalendarOpen} onOpenChange={(open) => {
              if (!open && dateRange?.from && !dateRange?.to) return;
              setMobileCalendarOpen(open);
            }}>
              <PopoverTrigger asChild>
                <button
                  className="w-full flex items-center px-3 h-12 hover:bg-muted/40 transition-colors text-left rounded-lg"
                >
                  <span className={cn("text-sm", !dateRange?.from && "text-muted-foreground")}>
                    {dateRange?.from && dateRange?.to
                      ? `${format(dateRange.from, "EEE M/d")}  ${pickupTime}  –  ${format(dateRange.to, "EEE M/d")}  ${returnTime}`
                      : dateRange?.from
                        ? `${format(dateRange.from, "EEE M/d")}  ${pickupTime}  – ...`
                        : t("booking.searchForm.selectDates")}
                  </span>
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0 z-50 pointer-events-auto" align="start" sideOffset={4} onInteractOutside={(e) => {
                if (dateRange?.from && !dateRange?.to) e.preventDefault();
              }}>
                {calendarContent}
              </PopoverContent>
            </Popover>
          </div>

          {/* Search button full width */}
          <div className="p-2 pt-1">
            <Button
              onClick={handleSearch}
              disabled={!canSearch}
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

      {/* Address input if needed (requires_customer_address) */}
      {showPickupAddressInput && (
        <div className="mt-2 px-2">
          <Input
            placeholder={`${selectedPickupLocationData?.name} — ${t("booking.searchForm.enterLocation")}`}
            value={pickupLocationDetails}
            onChange={(e) => setPickupLocationDetails(e.target.value)}
            className="max-w-md"
          />
        </div>
      )}

      {showReturnAddressInput && (
        <div className="mt-2 px-2">
          <Input
            placeholder={`${selectedReturnLocationData?.name} — ${t("booking.searchForm.enterLocation")}`}
            value={pickupLocationDetails}
            onChange={(e) => setPickupLocationDetails(e.target.value)}
            className="max-w-md"
          />
        </div>
      )}
      {isSelfPickup && selfPickupAddresses.length > 0 && (
        <div className="mt-2 px-2">
          {selfPickupAddresses.length === 1 ? (
            <SelfPickupAddressSelector
              addresses={selfPickupAddresses}
              value={selfPickupAddresses[0].address}
              onChange={() => {}}
            />
          ) : (
            <SelfPickupAddressSelector
              addresses={selfPickupAddresses}
              value={pickupLocationDetails}
              onChange={setPickupLocationDetails}
              className="max-w-md"
            />
          )}
        </div>
      )}
    </div>
  );
}