import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useBasePath } from "@/hooks/use-base-path";
import { format, addDays } from "date-fns";
import { Calendar as CalendarIcon, MapPin, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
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

  const [pickupDate, setPickupDate] = useState<Date>();
  const [returnDate, setReturnDate] = useState<Date>();
  const [pickupTime, setPickupTime] = useState<string>("09:00");
  const [returnTime, setReturnTime] = useState<string>("09:00");
  const [pickupLocation, setPickupLocation] = useState<string>("");
  const [returnLocation, setReturnLocation] = useState<string>("");
  const [pickupLocationDetails, setPickupLocationDetails] = useState<string>("");

  // Auto-fill return location when pickup changes
  useEffect(() => {
    if (pickupLocation && !returnLocation) {
      setReturnLocation(pickupLocation);
    }
  }, [pickupLocation]);

  const selectedReturnLocationData = locations?.find((l) => l.id === returnLocation);
  const showAddressInput = selectedReturnLocationData?.requires_customer_address;

  const handleSearch = () => {
    const params = new URLSearchParams();
    if (pickupDate) params.set("pickup", pickupDate.toISOString());
    if (returnDate) params.set("return", returnDate.toISOString());
    if (pickupTime) params.set("pickupTime", pickupTime);
    if (returnTime) params.set("returnTime", returnTime);
    if (pickupLocation) params.set("location", pickupLocation);
    if (returnLocation) params.set("returnLocation", returnLocation);
    if (pickupLocationDetails) params.set("locationDetails", pickupLocationDetails);

    navigate(`${basePath}/vehicles?${params.toString()}`);
  };

  const isHero = variant === "hero";

  return (
    <div className={cn(
      "rounded-xl bg-card p-4 md:p-6 shadow-lg border",
      isHero && "md:p-8",
      className
    )}>
      <div className="space-y-4">
        {/* Row 1: Dates & Times */}
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t("booking.searchForm.pickupDate")}</label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal h-10",
                    !pickupDate && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
                  <span className="truncate">{pickupDate ? format(pickupDate, "dd-MM-yyyy") : t("booking.searchForm.selectDate")}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={pickupDate}
                  onSelect={setPickupDate}
                  disabled={(date) => date < new Date()}
                  initialFocus
                  className="p-3 pointer-events-auto"
                />
              </PopoverContent>
            </Popover>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t("booking.searchForm.pickupTime", "Pickup Time")}</label>
            <TimeSelect value={pickupTime} onChange={setPickupTime} placeholder={t("booking.searchForm.time")} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t("booking.searchForm.returnDate")}</label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal h-10",
                    !returnDate && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
                  <span className="truncate">{returnDate ? format(returnDate, "dd-MM-yyyy") : t("booking.searchForm.selectDate")}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={returnDate}
                  onSelect={setReturnDate}
                  disabled={(date) => {
                    if (!pickupDate) return false;
                    const minDate = minReservationDays > 1 ? addDays(pickupDate, minReservationDays - 1) : pickupDate;
                    return date < minDate;
                  }}
                  initialFocus
                  className="p-3 pointer-events-auto"
                />
              </PopoverContent>
            </Popover>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t("booking.searchForm.returnTime", "Return Time")}</label>
            <TimeSelect value={returnTime} onChange={setReturnTime} placeholder={t("booking.searchForm.time")} />
          </div>
        </div>

        {/* Row 2: Locations side by side */}
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t("booking.searchForm.pickupLocation")}</label>
            <Select value={pickupLocation} onValueChange={(val) => {
              setPickupLocation(val);
              // Auto-fill return location to match
              setReturnLocation(val);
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
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t("booking.searchForm.returnLocation", "Return Location")}</label>
            <Select value={returnLocation} onValueChange={setReturnLocation}>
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
        </div>

        {/* Address input when "requires_customer_address" location is selected */}
        {showAddressInput && (
          <div className="space-y-1.5">
            <label className="text-sm font-medium">
              {selectedReturnLocationData?.name}
            </label>
            <Input
              placeholder={t("booking.searchForm.enterLocation", "Enter a location")}
              value={pickupLocationDetails}
              onChange={(e) => setPickupLocationDetails(e.target.value)}
            />
          </div>
        )}

        {/* Search button */}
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
