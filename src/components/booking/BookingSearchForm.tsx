import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useBasePath } from "@/hooks/use-base-path";
import { format, addDays, differenceInDays } from "date-fns";
import { Calendar as CalendarIcon, MapPin, Search } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";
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

  // Sync return location with pickup when toggle is off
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

  const isHero = variant === "hero";

  const dateLabel = dateRange?.from && dateRange?.to
    ? `${format(dateRange.from, "MMM d")} → ${format(dateRange.to, "MMM d")}`
    : dateRange?.from
      ? `${format(dateRange.from, "MMM d")} → ...`
      : t("booking.searchForm.selectDates");

  return (
    <div className={cn(
      "rounded-xl bg-card p-4 md:p-6 shadow-lg border",
      isHero && "md:p-8",
      className
    )}>
      <div className="space-y-4">
        {/* Row 1: Date Range */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium">{t("booking.searchForm.pickupDate")} & {t("booking.searchForm.returnDate")}</label>
          <Popover open={calendarOpen} onOpenChange={(open) => {
              // Only allow closing if we have a complete range or user explicitly closes
              if (!open && dateRange?.from && !dateRange?.to) return;
              setCalendarOpen(open);
            }}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn(
                  "w-full justify-start text-left font-normal h-10",
                  !dateRange?.from && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
                <span className="truncate">{dateLabel}</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start" sideOffset={4} onInteractOutside={(e) => {
              // Prevent closing when only start date is selected
              if (dateRange?.from && !dateRange?.to) e.preventDefault();
            }}>
              <DayPicker
                mode="range"
                selected={dateRange}
                onSelect={(range) => {
                  if (!range?.from) {
                    setDateRange(undefined);
                    return;
                  }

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
                  nav_button: cn(
                    buttonVariants({ variant: "outline" }),
                    "h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100",
                  ),
                  nav_button_previous: "absolute left-1",
                  nav_button_next: "absolute right-1",
                  table: "w-full border-collapse space-y-1",
                  head_row: "flex",
                  head_cell: "text-muted-foreground rounded-md w-9 font-normal text-[0.8rem]",
                  row: "flex w-full mt-2",
                  cell: "h-9 w-9 text-center text-sm p-0 relative [&:has([aria-selected].day-range-end)]:rounded-r-md [&:has([aria-selected].day-outside)]:bg-primary/10 [&:has([aria-selected])]:bg-primary/10 first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md focus-within:relative focus-within:z-20",
                  day: cn(buttonVariants({ variant: "ghost" }), "h-9 w-9 p-0 font-normal aria-selected:opacity-100 rounded-md"),
                  day_range_end: "day-range-end rounded-md",
                  day_range_start: "day-range-start rounded-md",
                  day_selected:
                    "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground rounded-md",
                  day_today: "border border-muted-foreground/40 font-bold",
                  day_outside:
                    "day-outside text-muted-foreground opacity-50 aria-selected:bg-primary/10 aria-selected:text-muted-foreground aria-selected:opacity-30",
                  day_disabled: "text-muted-foreground opacity-50",
                  day_range_middle: "aria-selected:bg-primary/10 aria-selected:text-foreground rounded-none",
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
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs h-7 ml-auto"
                    onClick={() => setDateRange(undefined)}
                  >
                    {t("common.clear", "Clear")}
                  </Button>
                )}
              </div>
            </PopoverContent>
          </Popover>
        </div>

        {/* Row 2: Times */}
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t("booking.searchForm.pickupTime")}</label>
            <TimeSelect value={pickupTime} onChange={setPickupTime} placeholder={t("booking.searchForm.time")} />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t("booking.searchForm.returnTime")}</label>
            <TimeSelect value={returnTime} onChange={setReturnTime} placeholder={t("booking.searchForm.time")} />
          </div>
        </div>

        {/* Row 3: Pickup Location */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium">{t("booking.searchForm.pickupLocation")}</label>
          <Select value={pickupLocation} onValueChange={(val) => {
            setPickupLocation(val);
            if (!differentReturnLocation) setReturnLocation(val);
          }}>
            <SelectTrigger className="w-full">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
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

        {/* Row 4: Different return location toggle */}
        {showReturnToggle && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Switch
                checked={differentReturnLocation}
                onCheckedChange={(checked) => {
                  setDifferentReturnLocation(checked);
                  if (!checked) setReturnLocation(pickupLocation);
                }}
              />
              <label className="text-sm cursor-pointer" onClick={() => {
                setDifferentReturnLocation(!differentReturnLocation);
                if (differentReturnLocation) setReturnLocation(pickupLocation);
              }}>
                {t("booking.searchForm.differentReturnLocation")}
              </label>
            </div>

            {differentReturnLocation && (
              <div className="space-y-1.5">
                <label className="text-sm font-medium">{t("booking.searchForm.returnLocation")}</label>
                <Select value={returnLocation} onValueChange={setReturnLocation}>
                  <SelectTrigger className="w-full">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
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
            )}
          </div>
        )}

        {/* Row 5: Address input */}
        {showAddressInput && (
          <div className="space-y-1.5">
            <label className="text-sm font-medium">
              {selectedReturnLocationData?.name}
            </label>
            <Input
              placeholder={t("booking.searchForm.enterLocation")}
              value={pickupLocationDetails}
              onChange={(e) => setPickupLocationDetails(e.target.value)}
            />
          </div>
        )}

        {/* Row 6: Search button */}
        <Button
          onClick={handleSearch}
          className="w-full hover:opacity-90"
          size="lg"
          style={{
            backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
            color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
          }}
        >
          <Search className="mr-2 h-4 w-4" />
          {t("booking.searchForm.searchCars")}
        </Button>
      </div>
    </div>
  );
}
