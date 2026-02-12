import { useState, useMemo } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useTenant } from "@/contexts/TenantContext";
import { format, addDays, isBefore, startOfDay } from "date-fns";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { VehicleFilters } from "@/components/booking/VehicleFilters";
import { useAvailableCarModels } from "@/hooks/use-public-data";
import { useCurrency } from "@/hooks/use-currency";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { SlidersHorizontal, CalendarIcon, AlertCircle, Car, Users, Fuel, ArrowRight, Sparkles, RefreshCw } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Label } from "@/components/ui/label";

export default function Vehicles() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { format: formatPrice } = useCurrency();
  
  // Get dates from URL params (set from hero search)
  const pickupDateParam = searchParams.get("pickup");
  const returnDateParam = searchParams.get("return");
  const locationParam = searchParams.get("location");
  const pickupTimeParam = searchParams.get("pickupTime");
  const returnTimeParam = searchParams.get("returnTime");
  
  const pickupDate = pickupDateParam ? new Date(pickupDateParam) : undefined;
  const returnDate = returnDateParam ? new Date(returnDateParam) : undefined;

  // Fetch car models filtered by availability for selected dates
  const { data: carModels, isLoading } = useAvailableCarModels(pickupDate, returnDate);

  // Filter state
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedTransmissions, setSelectedTransmissions] = useState<string[]>([]);
  const [selectedFuelTypes, setSelectedFuelTypes] = useState<string[]>([]);
  const [priceRange, setPriceRange] = useState<[number, number]>([0, 500]);

  // Extract unique filter options
  const filterOptions = useMemo(() => {
    if (!carModels) return { categories: [], transmissions: [], fuelTypes: [], maxPrice: 500 };

    const categories = new Set<string>();
    const transmissions = new Set<string>();
    const fuelTypes = new Set<string>();
    let maxPrice = 0;

    carModels.forEach((model) => {
      if (model.category) categories.add(model.category);
      if (model.transmission) transmissions.add(model.transmission);
      if (model.fuel_type) fuelTypes.add(model.fuel_type);
      if (model.daily_rate > maxPrice) {
        maxPrice = model.daily_rate;
      }
    });

    return {
      categories: Array.from(categories).sort(),
      transmissions: Array.from(transmissions).sort(),
      fuelTypes: Array.from(fuelTypes).sort(),
      maxPrice: Math.ceil(maxPrice / 50) * 50 || 500,
    };
  }, [carModels]);

  // Filter car models based on selected filters
  const filteredModels = useMemo(() => {
    if (!carModels) return [];

    return carModels.filter((model) => {
      // Category filter
      if (selectedCategories.length > 0 && model.category && !selectedCategories.includes(model.category)) {
        return false;
      }

      // Transmission filter
      if (selectedTransmissions.length > 0 && model.transmission && !selectedTransmissions.includes(model.transmission)) {
        return false;
      }

      // Fuel type filter
      if (selectedFuelTypes.length > 0 && model.fuel_type && !selectedFuelTypes.includes(model.fuel_type)) {
        return false;
      }

      // Price filter
      if (model.daily_rate < priceRange[0] || model.daily_rate > priceRange[1]) {
        return false;
      }

      return true;
    });
  }, [carModels, selectedCategories, selectedTransmissions, selectedFuelTypes, priceRange]);

  const clearFilters = () => {
    setSelectedCategories([]);
    setSelectedTransmissions([]);
    setSelectedFuelTypes([]);
    setPriceRange([0, filterOptions.maxPrice]);
  };

  const FiltersContent = (
    <VehicleFilters
      categories={filterOptions.categories}
      selectedCategories={selectedCategories}
      onCategoryChange={setSelectedCategories}
      transmissions={filterOptions.transmissions}
      selectedTransmissions={selectedTransmissions}
      onTransmissionChange={setSelectedTransmissions}
      fuelTypes={filterOptions.fuelTypes}
      selectedFuelTypes={selectedFuelTypes}
      onFuelTypeChange={setSelectedFuelTypes}
      priceRange={priceRange}
      maxPrice={filterOptions.maxPrice}
      onPriceChange={setPriceRange}
      onClearFilters={clearFilters}
    />
  );

  const hasDateFilter = !!(pickupDate && returnDate);

  return (
    <PublicLayout>
      {/* Hero header */}
      <section 
        className="relative py-12 md:py-16 overflow-hidden"
        style={{ 
          background: `linear-gradient(135deg, hsl(var(--dynamic-primary, var(--primary))) 0%, hsl(var(--dynamic-accent, var(--accent))) 100%)`
        }}
      >
        <div className="absolute inset-0 opacity-10">
          <div className="absolute inset-0" style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg width='40' height='40' viewBox='0 0 40 40' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%23ffffff' fill-opacity='1' fill-rule='evenodd'%3E%3Cpath d='M0 40L40 0H20L0 20M40 40V20L20 40'/%3E%3C/g%3E%3C/svg%3E")`
          }} />
        </div>
        
        <div className="container relative">
          <div className="max-w-2xl">
            <Badge 
              className="mb-4"
              style={{ 
                backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.3)`,
                color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))`
              }}
            >
              <Sparkles className="h-3 w-3 mr-1" />
              {hasDateFilter ? "Available Vehicles" : "Our Fleet"}
            </Badge>
            <h1 
              className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4"
              style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}
            >
              {hasDateFilter ? "Choose Your Perfect Ride" : "Explore Our Fleet"}
            </h1>
            {hasDateFilter ? (
              <div 
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full"
                style={{ 
                  backgroundColor: `hsl(var(--dynamic-background, var(--background)) / 0.2)`,
                  color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))`
                }}
              >
                <CalendarIcon className="h-4 w-4" />
                <span className="font-medium">
                  {format(pickupDate, "MMM d")} {pickupTimeParam ? `at ${pickupTimeParam}` : ""} — {format(returnDate, "MMM d, yyyy")} {returnTimeParam ? `at ${returnTimeParam}` : ""}
                </span>
              </div>
            ) : (
              <p 
                className="text-lg opacity-90"
                style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}
              >
                Browse our selection of quality rental vehicles
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="container py-8 md:py-12">
        {!hasDateFilter && (
          <Alert className="mb-8 border-2" style={{ borderColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.3)` }}>
            <AlertCircle className="h-4 w-4" style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }} />
            <AlertDescription>
              <Link to="/" className="font-medium underline" style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }}>
                Select your pickup and return dates
              </Link>{" "}
              to see which vehicles are available for your trip.
            </AlertDescription>
          </Alert>
        )}

        <div className="flex items-center justify-between mb-8">
          <p className="text-lg">
            <span className="font-bold" style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }}>
              {filteredModels.length}
            </span>{" "}
            <span className="text-muted-foreground">
              {filteredModels.length === 1 ? "vehicle" : "vehicles"} {hasDateFilter ? "available" : "in fleet"}
            </span>
          </p>

          {/* Mobile filter button */}
          <Sheet>
            <SheetTrigger asChild>
              <Button 
                variant="outline" 
                className="lg:hidden"
                style={{ borderColor: `hsl(var(--dynamic-accent, var(--accent)))` }}
              >
                <SlidersHorizontal className="h-4 w-4 mr-2" />
                Filters
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-80">
              <div className="mt-6">{FiltersContent}</div>
            </SheetContent>
          </Sheet>
        </div>

        <div className="flex gap-8 lg:gap-12">
          {/* Desktop filters sidebar */}
          <aside className="hidden lg:block w-72 shrink-0">
            <div 
              className="sticky top-24 rounded-2xl border-2 p-6"
              style={{ 
                backgroundColor: `hsl(var(--dynamic-card, var(--card)))`,
                borderColor: `hsl(var(--dynamic-border, var(--border)))`
              }}
            >
              <h2 className="font-bold text-lg mb-6">Filters</h2>
              {FiltersContent}
            </div>
          </aside>

          {/* Car model grid */}
          <div className="flex-1">
            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="rounded-2xl border-2 overflow-hidden">
                    <Skeleton className="aspect-[16/10]" />
                    <div className="p-6 space-y-4">
                      <Skeleton className="h-6 w-3/4" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-12 w-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredModels.length === 0 ? (
              <NoVehiclesAvailable 
                hasDateFilter={hasDateFilter}
                pickupDate={pickupDate}
                returnDate={returnDate}
                onClearFilters={clearFilters}
                onDatesChange={(newPickup, newReturn) => {
                  const params = new URLSearchParams(searchParams);
                  params.set("pickup", newPickup.toISOString());
                  params.set("return", newReturn.toISOString());
                  setSearchParams(params);
                }}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
                {filteredModels.map((model) => (
                  <VehicleCard 
                    key={model.id} 
                    carModel={model} 
                    formatPrice={formatPrice}
                    pickupDate={pickupDate}
                    returnDate={returnDate}
                    locationId={locationParam || undefined}
                    pickupTime={pickupTimeParam || undefined}
                    returnTime={returnTimeParam || undefined}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}

function VehicleCard({ 
  carModel, 
  formatPrice,
  pickupDate,
  returnDate,
  locationId,
  pickupTime,
  returnTime,
}: { 
  carModel: {
    id: string;
    brand: string;
    model: string;
    category: string | null;
    daily_rate: number;
    image_url: string | null;
    seats: number | null;
    transmission: string | null;
    fuel_type: string | null;
  };
  formatPrice: (amount: number) => string;
  pickupDate?: Date;
  returnDate?: Date;
  locationId?: string;
  pickupTime?: string;
  returnTime?: string;
}) {
  const { tenantSlug } = useTenant();
  const basePath = tenantSlug ? `/t/${tenantSlug}` : "";

  // Build URL with date params
  const buildUrl = () => {
    const params = new URLSearchParams();
    if (pickupDate) params.set("pickup", pickupDate.toISOString());
    if (returnDate) params.set("return", returnDate.toISOString());
    if (pickupTime) params.set("pickupTime", pickupTime);
    if (returnTime) params.set("returnTime", returnTime);
    if (locationId) params.set("location", locationId);
    const queryString = params.toString();
    return `${basePath}/vehicles/${carModel.id}${queryString ? `?${queryString}` : ''}`;
  };

  return (
    <Link 
      to={buildUrl()}
      className="group rounded-2xl border-2 overflow-hidden transition-all duration-300 hover:shadow-2xl hover:-translate-y-1 hover:border-[hsl(var(--dynamic-accent,var(--accent)))]"
      style={{ 
        backgroundColor: `hsl(var(--dynamic-card, var(--card)))`,
        borderColor: `hsl(var(--dynamic-border, var(--border)))`
      }}
    >
      {/* Image */}
      <div 
        className="aspect-[16/10] relative overflow-hidden"
        style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}
      >
        {carModel.image_url ? (
          <img 
            src={carModel.image_url} 
            alt={`${carModel.brand} ${carModel.model}`}
            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Car className="h-20 w-20 text-muted-foreground/20" />
          </div>
        )}
        
        {/* Category */}
        {carModel.category && (
          <Badge 
            className="absolute top-4 left-4 font-medium"
            style={{ 
              backgroundColor: `hsl(var(--dynamic-primary, var(--primary)))`,
              color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))`
            }}
          >
            {carModel.category}
          </Badge>
        )}
      </div>

      {/* Content */}
      <div className="p-6">
        <div className="flex items-start justify-between gap-4 mb-4">
          <h3 className="text-xl font-bold group-hover:text-[hsl(var(--dynamic-accent,var(--accent)))] transition-colors">
            {carModel.brand} {carModel.model}
          </h3>
          <div className="text-right shrink-0">
            <div 
              className="text-2xl font-bold"
              style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }}
            >
              {formatPrice(carModel.daily_rate)}
            </div>
            <div className="text-sm text-muted-foreground">per day</div>
          </div>
        </div>
        
        <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground mb-6">
          {carModel.transmission && (
            <span className="capitalize flex items-center gap-1.5 bg-muted px-3 py-1 rounded-full">
              <GearIcon className="h-4 w-4" />
              {carModel.transmission}
            </span>
          )}
          {carModel.seats && (
            <span className="flex items-center gap-1.5 bg-muted px-3 py-1 rounded-full">
              <Users className="h-4 w-4" />
              {carModel.seats}
            </span>
          )}
          {carModel.fuel_type && (
            <span className="flex items-center gap-1.5 capitalize bg-muted px-3 py-1 rounded-full">
              <Fuel className="h-4 w-4" />
              {carModel.fuel_type}
            </span>
          )}
        </div>

        {/* CTA */}
        <div 
          className="flex items-center justify-between pt-4 border-t"
          style={{ borderColor: `hsl(var(--dynamic-border, var(--border)))` }}
        >
          <span 
            className="font-semibold"
            style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }}
          >
            View Details
          </span>
          <div 
            className="h-10 w-10 rounded-full flex items-center justify-center group-hover:translate-x-1 transition-transform"
            style={{ 
              backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)`,
              color: `hsl(var(--dynamic-accent, var(--accent)))`
            }}
          >
            <ArrowRight className="h-5 w-5" />
          </div>
        </div>
      </div>
    </Link>
  );
}

function GearIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 7h-9" />
      <path d="M14 17H5" />
      <circle cx="17" cy="17" r="3" />
      <circle cx="7" cy="7" r="3" />
    </svg>
  );
}

function NoVehiclesAvailable({
  hasDateFilter,
  pickupDate,
  returnDate,
  onClearFilters,
  onDatesChange,
}: {
  hasDateFilter: boolean;
  pickupDate?: Date;
  returnDate?: Date;
  onClearFilters: () => void;
  onDatesChange: (pickup: Date, returnDate: Date) => void;
}) {
  const [newPickupDate, setNewPickupDate] = useState<Date | undefined>(pickupDate);
  const [newReturnDate, setNewReturnDate] = useState<Date | undefined>(returnDate);
  const today = startOfDay(new Date());

  const handleSearch = () => {
    if (newPickupDate && newReturnDate) {
      onDatesChange(newPickupDate, newReturnDate);
    }
  };

  return (
    <div 
      className="text-center py-12 rounded-2xl border-2 border-dashed"
      style={{ borderColor: `hsl(var(--dynamic-border, var(--border)))` }}
    >
      <Car className="h-16 w-16 mx-auto mb-4 text-muted-foreground/30" />
      <p className="text-xl font-medium mb-2">
        {hasDateFilter 
          ? "No vehicles available for your dates"
          : "No vehicles match your filters"
        }
      </p>
      <p className="text-muted-foreground mb-6">
        {hasDateFilter 
          ? "Try selecting different dates to find available vehicles"
          : "Try adjusting your search criteria"
        }
      </p>

      {hasDateFilter && (
        <div 
          className="max-w-md mx-auto p-6 rounded-xl mb-6"
          style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}
        >
          <h3 className="font-semibold mb-4 flex items-center justify-center gap-2">
            <RefreshCw className="h-4 w-4" />
            Choose Different Dates
          </h3>
          
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div className="space-y-2">
              <Label className="text-sm text-muted-foreground">Pickup Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-start text-left font-normal"
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {newPickupDate ? format(newPickupDate, "MMM d, yyyy") : "Select date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={newPickupDate}
                    onSelect={(date) => {
                      setNewPickupDate(date);
                      // If return date is before new pickup, adjust it
                      if (date && newReturnDate && isBefore(newReturnDate, date)) {
                        setNewReturnDate(addDays(date, 1));
                      }
                    }}
                    disabled={(date) => isBefore(date, today)}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-2">
              <Label className="text-sm text-muted-foreground">Return Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-start text-left font-normal"
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {newReturnDate ? format(newReturnDate, "MMM d, yyyy") : "Select date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={newReturnDate}
                    onSelect={setNewReturnDate}
                    disabled={(date) => 
                      isBefore(date, today) || 
                      (newPickupDate ? isBefore(date, newPickupDate) : false)
                    }
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          <Button 
            onClick={handleSearch}
            disabled={!newPickupDate || !newReturnDate}
            className="w-full"
            style={{ 
              backgroundColor: `hsl(var(--dynamic-accent, var(--accent)))`,
              color: `hsl(var(--dynamic-accent-foreground, var(--accent-foreground)))`
            }}
          >
            Search Available Vehicles
          </Button>
        </div>
      )}

      <Button onClick={onClearFilters} variant="outline">
        Clear All Filters
      </Button>
    </div>
  );
}
