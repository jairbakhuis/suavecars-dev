import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTenant } from "@/contexts/TenantContext";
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

interface BookingSearchFormProps {
  className?: string;
  variant?: "hero" | "compact";
}

export function BookingSearchForm({ className, variant = "hero" }: BookingSearchFormProps) {
  const navigate = useNavigate();
  const { tenantSlug } = useTenant();
  const basePath = tenantSlug ? `/t/${tenantSlug}` : "";
  const { data: locations } = usePublicLocations();
  
  const [pickupDate, setPickupDate] = useState<Date>();
  const [returnDate, setReturnDate] = useState<Date>();
  const [pickupTime, setPickupTime] = useState<string>("09:00");
  const [returnTime, setReturnTime] = useState<string>("09:00");
  const [pickupLocation, setPickupLocation] = useState<string>("");

  const handleSearch = () => {
    const params = new URLSearchParams();
    if (pickupDate) params.set("pickup", pickupDate.toISOString());
    if (returnDate) params.set("return", returnDate.toISOString());
    if (pickupTime) params.set("pickupTime", pickupTime);
    if (returnTime) params.set("returnTime", returnTime);
    if (pickupLocation) params.set("location", pickupLocation);
    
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
        isHero ? "md:grid-cols-3 lg:grid-cols-6" : "md:grid-cols-3 lg:grid-cols-6"
      )}>
        {/* Pickup Date */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Pickup Date</label>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn(
                  "w-full justify-start text-left font-normal",
                  !pickupDate && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {pickupDate ? format(pickupDate, "PPP") : "Select date"}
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

        {/* Pickup Time */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Pickup Time</label>
          <TimeSelect value={pickupTime} onChange={setPickupTime} placeholder="Time" />
        </div>

        {/* Return Date */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Return Date</label>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn(
                  "w-full justify-start text-left font-normal",
                  !returnDate && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {returnDate ? format(returnDate, "PPP") : "Select date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={returnDate}
                onSelect={setReturnDate}
                disabled={(date) => date < (pickupDate || new Date())}
                initialFocus
                className="p-3 pointer-events-auto"
              />
            </PopoverContent>
          </Popover>
        </div>

        {/* Return Time */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Return Time</label>
          <TimeSelect value={returnTime} onChange={setReturnTime} placeholder="Time" />
        </div>

        {/* Location */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Pickup Location</label>
          <Select value={pickupLocation} onValueChange={setPickupLocation}>
            <SelectTrigger>
              <div className="flex items-center">
                <MapPin className="mr-2 h-4 w-4 text-muted-foreground" />
                <SelectValue placeholder="Any location" />
              </div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Any location</SelectItem>
              {locations?.map((location) => (
                <SelectItem key={location.id} value={location.id}>
                  {location.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Search Button */}
        <div className={cn("space-y-2", isHero && "md:self-end")}>
          {isHero && <label className="text-sm font-medium invisible">Search</label>}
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
            Search Cars
          </Button>
        </div>
      </div>
    </div>
  );
}
