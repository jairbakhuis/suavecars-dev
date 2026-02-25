import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useBasePath } from "@/hooks/use-base-path";
import { format } from "date-fns";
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
import { cn } from "@/lib/utils";
import { usePublicLocations } from "@/hooks/use-public-data";
import { TimeSelect } from "@/components/booking/TimeSelect";
import { useTranslation } from "react-i18next";
import { useBusinessSettings } from "@/hooks/use-settings";
import { addDays } from "date-fns";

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
  const [sameAsPickup, setSameAsPickup] = useState(true);

  const handleSearch = () => {
    const params = new URLSearchParams();
    if (pickupDate) params.set("pickup", pickupDate.toISOString());
    if (returnDate) params.set("return", returnDate.toISOString());
    if (pickupTime) params.set("pickupTime", pickupTime);
    if (returnTime) params.set("returnTime", returnTime);
    if (pickupLocation) params.set("location", pickupLocation);
    const effectiveReturnLocation = sameAsPickup ? pickupLocation : returnLocation;
    if (effectiveReturnLocation) params.set("returnLocation", effectiveReturnLocation);
    
    navigate(`${basePath}/vehicles?${params.toString()}`);
  };

  const isHero = variant === "hero";

  return (
    <div className={cn(
      "rounded-xl bg-card p-4 md:p-6 shadow-lg border",
      isHero && "md:p-8",
      className
    )}>
      <div className={cn(
        "grid gap-4",
        isHero ? "md:grid-cols-2 lg:grid-cols-4" : "md:grid-cols-2 lg:grid-cols-4"
      )}>
        <div className="space-y-2">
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
                <span className="truncate">{pickupDate ? format(pickupDate, "PPP") : t("booking.searchForm.selectDate")}</span>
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
          <TimeSelect value={pickupTime} onChange={setPickupTime} placeholder={t("booking.searchForm.time")} />
        </div>

        <div className="space-y-2">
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
                <span className="truncate">{returnDate ? format(returnDate, "PPP") : t("booking.searchForm.selectDate")}</span>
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
          <TimeSelect value={returnTime} onChange={setReturnTime} placeholder={t("booking.searchForm.time")} />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">{t("booking.searchForm.pickupLocation")}</label>
          <Select value={pickupLocation} onValueChange={(val) => {
            setPickupLocation(val);
            if (sameAsPickup) setReturnLocation(val);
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
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t("booking.searchForm.returnLocation", "Return Location")}</label>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant={sameAsPickup ? "default" : "outline"}
                size="sm"
                className="text-xs h-7 shrink-0"
                onClick={() => {
                  setSameAsPickup(!sameAsPickup);
                  if (!sameAsPickup) setReturnLocation(pickupLocation);
                }}
              >
                {t("booking.searchForm.sameAsPickup", "Same as pickup")}
              </Button>
            </div>
            {!sameAsPickup && (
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
            )}
          </div>
        </div>

        <div className={cn("space-y-2", isHero && "md:self-end")}>
          {isHero && <label className="text-sm font-medium invisible">{t("common.search")}</label>}
          <Button 
            onClick={handleSearch} 
            className="w-full hover:opacity-90"
            size={isHero ? "lg" : "default"}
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
    </div>
  );
}