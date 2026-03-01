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

  useEffect(() => {
    if (!differentReturnLocation && pickupLocation) {
      setReturnLocation(pickupLocation);
    }
  }, [pickupLocation, differentReturnLocation]);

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

  return (
    <div className={cn("w-full", className)}>
      {/* Main horizontal bar */}
      <div className="rounded-xl bg-card border-2 border-primary/30 shadow-lg p-1.5 flex flex-col lg:flex-row items-stretch gap-1.5">
        {/* Location */}
        <div className="flex-[2] min-w-0">
          <Select value={pickupLocation} onValueChange={(val) => {
            setPickupLocation(val);
            if (!differentReturnLocation) setReturnLocation(val);
          }}>
            <SelectTrigger className="w-full h-12 border-0 shadow-none bg-transparent px-3 focus:ring-0">
              <div className="flex items-center gap-2.5 flex-1 min-w-0">
                <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
                <div className="flex flex-col items-start min-w-0">
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium leading-none">{t("booking.searchForm.pickupLocation")}</span>
                  <SelectValue placeholder={t("booking.searchForm.anyLocation")} />
                </div>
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

        <div className="hidden lg:block w-px bg-border self-stretch my-2" />

        {/* Pickup Date */}
        <Popover open={calendarOpen} onOpenChange={(open) => {
          if (!open && dateRange?.from && !dateRange?.to) return;
          setCalendarOpen(open);
        }}>
          <PopoverTrigger asChild>
            <button className="flex-1 min-w-0 flex items-center gap-2.5 px-3 h-12 rounded-lg hover:bg-muted/50 transition-colors text-left">
              <CalendarIcon className="h-4 w-4 text-muted-foreground shrink-0" />
              <div className="flex flex-col min-w-0">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium leading-none">{t("booking.searchForm.pickupDate")}</span>
                <span className={cn("text-sm truncate", !dateRange?.from && "text-muted-foreground")}>
                  {dateRange?.from ? format(dateRange.from, "EEE, MMM d") : t("booking.searchForm.selectDates")}
                </span>
              </div>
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
            <div className="px-4 pb-3 flex items-center justify-between">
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

        <div className="hidden lg:block w-px bg-border self-stretch my-2" />

        {/* Pickup Time */}
        <div className="flex-1 min-w-0 flex items-center gap-2.5 px-3">
          <Clock className="h-4 w-4 text-muted-foreground shrink-0" />
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium leading-none">{t("booking.searchForm.pickupTime")}</span>
            <TimeSelect value={pickupTime} onChange={setPickupTime} placeholder={t("booking.searchForm.time")} hideIcon className="border-0 shadow-none bg-transparent h-7 px-0 focus:ring-0 text-sm" />
          </div>
        </div>

        <div className="hidden lg:block w-px bg-border self-stretch my-2" />

        {/* Return Date */}
        <div className="flex-1 min-w-0 flex items-center gap-2.5 px-3 h-12">
          <CalendarIcon className="h-4 w-4 text-muted-foreground shrink-0" />
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium leading-none">{t("booking.searchForm.returnDate")}</span>
            <span className={cn("text-sm truncate", !dateRange?.to && "text-muted-foreground")} onClick={() => setCalendarOpen(true)}>
              {dateRange?.to ? format(dateRange.to, "EEE, MMM d") : "—"}
            </span>
          </div>
        </div>

        <div className="hidden lg:block w-px bg-border self-stretch my-2" />

        {/* Return Time */}
        <div className="flex-1 min-w-0 flex items-center gap-2.5 px-3">
          <Clock className="h-4 w-4 text-muted-foreground shrink-0" />
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium leading-none">{t("booking.searchForm.returnTime")}</span>
            <TimeSelect value={returnTime} onChange={setReturnTime} placeholder={t("booking.searchForm.time")} hideIcon className="border-0 shadow-none bg-transparent h-7 px-0 focus:ring-0 text-sm" />
          </div>
        </div>

        {/* Search Button */}
        <Button
          onClick={handleSearch}
          className="h-12 px-6 rounded-lg shrink-0 hover:opacity-90"
          size="lg"
          style={{
            backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
            color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
          }}
        >
          <Search className="h-4 w-4 lg:mr-2" />
          <span className="hidden lg:inline">{t("booking.searchForm.searchCars")}</span>
        </Button>
      </div>

      {/* Secondary row for extra options */}
      {(showAddressInput) && (
        <div className="mt-2 px-2">
          {showAddressInput && (
            <Input
              placeholder={`${selectedReturnLocationData?.name} — ${t("booking.searchForm.enterLocation")}`}
              value={pickupLocationDetails}
              onChange={(e) => setPickupLocationDetails(e.target.value)}
              className="max-w-md"
            />
          )}
        </div>
      )}
    </div>
  );
}
