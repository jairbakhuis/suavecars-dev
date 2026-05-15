import { useState, useMemo } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useTenant } from "@/contexts/TenantContext";
import { useBasePath } from "@/hooks/use-base-path";
import { format, addDays, isBefore, startOfDay, isSameDay } from "date-fns";
import { toLocalDateString, parseCalendarDate, combineDateAndTime } from "@/lib/date-time-utils";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { VehicleFilters } from "@/components/booking/VehicleFilters";
import { useAvailableCarModels, usePublicCarCategories, usePublicConfigOptions } from "@/hooks/use-public-data";
import { useBusinessSettings } from "@/hooks/use-settings";
import { useCurrency } from "@/hooks/use-currency";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { SlidersHorizontal, CalendarIcon, AlertCircle, Car, Users, Fuel, ArrowRight, Sparkles, RefreshCw, Briefcase } from "lucide-react";
import { renderIcon } from "@/components/ui/icon-picker";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import { DayPicker, DateRange } from "react-day-picker";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";
import { usePublicFleetBlockedDates } from "@/hooks/use-fleet-blocked-dates";
import { CalendarBlockedLegend } from "@/components/booking/CalendarBlockedLegend";

export default function Vehicles() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { format: formatPrice } = useCurrency();
  
  const pickupDateParam = searchParams.get("pickup");
  const returnDateParam = searchParams.get("return");
  const locationParam = searchParams.get("location");
  const returnLocationParam = searchParams.get("returnLocation");
  const pickupTimeParam = searchParams.get("pickupTime");
  const returnTimeParam = searchParams.get("returnTime");
  
  const pickupDate = pickupDateParam ? combineDateAndTime(parseCalendarDate(pickupDateParam), pickupTimeParam || "09:00") : undefined;
  const returnDate = returnDateParam ? combineDateAndTime(parseCalendarDate(returnDateParam), returnTimeParam || "09:00") : undefined;

  const { data: carModels, isLoading } = useAvailableCarModels(pickupDate, returnDate);
  const { data: carCategories = [] } = usePublicCarCategories();
  const { data: configOptions = [] } = usePublicConfigOptions();
  const { data: settings = [] } = useBusinessSettings();
  const minReservationDays = parseInt(settings.find((s) => s.key === "min_reservation_days")?.value || "0");

  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedTransmissions, setSelectedTransmissions] = useState<string[]>([]);
  const [selectedFuelTypes, setSelectedFuelTypes] = useState<string[]>([]);
  const [priceRange, setPriceRange] = useState<[number, number]>([0, 500]);

  const filterOptions = useMemo(() => {
    if (!carModels) return { categories: [], transmissions: [], fuelTypes: [], maxPrice: 500 };

    const categoryNames = new Set<string>();
    const transmissionValues = new Set<string>();
    const fuelTypeValues = new Set<string>();
    let maxPrice = 0;

    carModels.forEach((model) => {
      if (model.category) categoryNames.add(model.category);
      if (model.transmission) transmissionValues.add(model.transmission);
      if (model.fuel_type) fuelTypeValues.add(model.fuel_type);
      if (model.daily_rate > maxPrice) maxPrice = model.daily_rate;
    });

    // Map category names to objects with icons from car_categories table
    const categories = Array.from(categoryNames).sort().map((name) => {
      const cat = carCategories.find((c) => c.name === name);
      return { name, icon: cat?.icon ?? null };
    });

    // Map transmission values to objects with icons from config_options table
    const transmissions = Array.from(transmissionValues).sort().map((value) => {
      const opt = configOptions.find((o) => o.category === "transmission" && o.value === value);
      return { value, label: opt?.label || value, icon: opt?.icon ?? null };
    });

    // Map fuel types to objects with icons from config_options table
    const fuelTypes = Array.from(fuelTypeValues).sort().map((value) => {
      const opt = configOptions.find((o) => o.category === "fuel_type" && o.value === value);
      return { value, label: opt?.label || value, icon: opt?.icon ?? null };
    });

    return {
      categories,
      transmissions,
      fuelTypes,
      maxPrice: Math.ceil(maxPrice / 50) * 50 || 500,
    };
  }, [carModels, carCategories, configOptions]);

  const filteredModels = useMemo(() => {
    if (!carModels) return [];

    return carModels.filter((model) => {
      if (selectedCategories.length > 0 && model.category && !selectedCategories.includes(model.category)) return false;
      if (selectedTransmissions.length > 0 && model.transmission && !selectedTransmissions.includes(model.transmission)) return false;
      if (selectedFuelTypes.length > 0 && model.fuel_type && !selectedFuelTypes.includes(model.fuel_type)) return false;
      if (model.daily_rate < priceRange[0] || model.daily_rate > priceRange[1]) return false;
      return true;
    });
  }, [carModels, selectedCategories, selectedTransmissions, selectedFuelTypes, priceRange]);

  const clearFilters = () => {
    setSelectedCategories([]);
    setSelectedTransmissions([]);
    setSelectedFuelTypes([]);
    setPriceRange([0, filterOptions.maxPrice]);
    // Also clear date filters from URL
    const params = new URLSearchParams(searchParams);
    params.delete("pickup");
    params.delete("return");
    params.delete("pickupTime");
    params.delete("returnTime");
    setSearchParams(params);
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
              {hasDateFilter ? t("public.vehicles.availableVehicles") : t("public.vehicles.ourFleet")}
            </Badge>
            <h1 
              className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4"
              style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}
            >
              {hasDateFilter ? t("public.vehicles.chooseYourRide") : t("public.vehicles.exploreFleet")}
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
                  {pickupDate ? format(pickupDate, "MMM d") : ""} {pickupTimeParam ? `at ${pickupTimeParam}` : ""} — {returnDate ? format(returnDate, "MMM d, yyyy") : ""} {returnTimeParam ? `at ${returnTimeParam}` : ""}
                </span>
              </div>
            ) : (
              <p 
                className="text-lg opacity-90"
                style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}
              >
                {t("public.vehicles.browseSelection")}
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
                {t("public.vehicles.selectDatesAlert")}
              </Link>{" "}
              {t("public.vehicles.selectDatesAlertSuffix")}
            </AlertDescription>
          </Alert>
        )}

        <div className="flex items-center justify-between mb-8">
          <p className="text-lg">
            <span className="font-bold" style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }}>
              {filteredModels.length}
            </span>{" "}
            <span className="text-muted-foreground">
              {filteredModels.length === 1 ? t("common.vehicle") : t("common.vehicles")} {hasDateFilter ? t("common.available") : t("common.inFleet")}
            </span>
          </p>

          <Sheet>
            <SheetTrigger asChild>
              <Button 
                variant="outline" 
                className="lg:hidden"
                style={{ borderColor: `hsl(var(--dynamic-accent, var(--accent)))` }}
              >
                <SlidersHorizontal className="h-4 w-4 mr-2" />
                {t("public.vehicles.filters")}
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-80">
              <div className="mt-6">{FiltersContent}</div>
            </SheetContent>
          </Sheet>
        </div>

        <div className="flex gap-8 lg:gap-12">
          <aside className="hidden lg:block w-72 shrink-0">
            <div 
              className="sticky top-24 rounded-2xl border-2 p-6"
              style={{ 
                backgroundColor: `hsl(var(--dynamic-card, var(--card)))`,
                borderColor: `hsl(var(--dynamic-border, var(--border)))`
              }}
            >
              <h2 className="font-bold text-lg mb-6">{t("public.vehicles.filters")}</h2>
              {FiltersContent}
            </div>
          </aside>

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
                minReservationDays={minReservationDays}
                onDatesChange={(newPickup, newReturn) => {
                  const params = new URLSearchParams(searchParams);
                  params.set("pickup", toLocalDateString(newPickup));
                  params.set("return", toLocalDateString(newReturn));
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
                    returnLocationId={returnLocationParam || undefined}
                    pickupTime={pickupTimeParam || undefined}
                    returnTime={returnTimeParam || undefined}
                    carCategories={carCategories}
                    configOptions={configOptions}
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
  returnLocationId,
  pickupTime,
  returnTime,
  carCategories,
  configOptions,
}: { 
  carModel: {
    id: string;
    brand: string;
    model: string;
    category: string | null;
    daily_rate: number;
    image_url: string | null;
    seats: number | null;
    luggage_capacity?: number | null;
    transmission: string | null;
    fuel_type: string | null;
  };
  formatPrice: (amount: number) => string;
  pickupDate?: Date;
  returnDate?: Date;
  locationId?: string;
  returnLocationId?: string;
  pickupTime?: string;
  returnTime?: string;
  carCategories: { name: string; icon: string | null }[];
  configOptions: { category: string; value: string; label: string; icon: string | null }[];
}) {
  const { t } = useTranslation();
  const basePath = useBasePath();

  const buildUrl = () => {
    const params = new URLSearchParams();
    if (pickupDate) params.set("pickup", toLocalDateString(pickupDate));
    if (returnDate) params.set("return", toLocalDateString(returnDate));
    if (pickupTime) params.set("pickupTime", pickupTime);
    if (returnTime) params.set("returnTime", returnTime);
    if (locationId) params.set("location", locationId);
    if (returnLocationId) params.set("returnLocation", returnLocationId);
    const queryString = params.toString();
    return `${basePath}/vehicles/${carModel.id}${queryString ? `?${queryString}` : ''}`;
  };

  const categoryIcon = carModel.category
    ? carCategories.find((c) => c.name === carModel.category)?.icon ?? null
    : null;
  const transmissionOpt = carModel.transmission
    ? configOptions.find((o) => o.category === "transmission" && o.value === carModel.transmission)
    : null;
  const fuelOpt = carModel.fuel_type
    ? configOptions.find((o) => o.category === "fuel_type" && o.value === carModel.fuel_type)
    : null;

  return (
    <Link 
      to={buildUrl()}
      className="group rounded-2xl border-2 overflow-hidden transition-all duration-300 hover:shadow-2xl hover:-translate-y-1 hover:border-[hsl(var(--dynamic-accent,var(--accent)))]"
      style={{ 
        backgroundColor: `hsl(var(--dynamic-card, var(--card)))`,
        borderColor: `hsl(var(--dynamic-border, var(--border)))`
      }}
    >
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
        
        {carModel.category && (
          <Badge 
            className="absolute top-4 left-4 font-medium flex items-center gap-1"
            style={{ 
              backgroundColor: `hsl(var(--dynamic-primary, var(--primary)))`,
              color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))`
            }}
          >
            {categoryIcon && renderIcon(categoryIcon, "h-3 w-3")}
            {carModel.category}
          </Badge>
        )}
      </div>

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
            <div className="text-sm text-muted-foreground">{t("common.perDay")}</div>
          </div>
        </div>
        
        <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground mb-6">
          {carModel.transmission && (
            <span className="capitalize flex items-center gap-1.5 bg-muted px-3 py-1 rounded-full">
              {transmissionOpt?.icon ? renderIcon(transmissionOpt.icon, "h-4 w-4") : <GearIcon className="h-4 w-4" />}
              {transmissionOpt?.label || carModel.transmission}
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
              {fuelOpt?.icon ? renderIcon(fuelOpt.icon, "h-4 w-4") : <Fuel className="h-4 w-4" />}
              {fuelOpt?.label || carModel.fuel_type}
            </span>
          )}
          {carModel.luggage_capacity != null && carModel.luggage_capacity > 0 && (
            <span className="flex items-center gap-1.5 bg-muted px-3 py-1 rounded-full">
              <Briefcase className="h-4 w-4" />
              {carModel.luggage_capacity}
            </span>
          )}
        </div>

        <div 
          className="flex items-center justify-between pt-4 border-t"
          style={{ borderColor: `hsl(var(--dynamic-border, var(--border)))` }}
        >
          <span 
            className="font-semibold"
            style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }}
          >
            {t("public.viewDetails")}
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
  minReservationDays = 1,
}: {
  hasDateFilter: boolean;
  pickupDate?: Date;
  returnDate?: Date;
  onClearFilters: () => void;
  onDatesChange: (pickup: Date, returnDate: Date) => void;
  minReservationDays?: number;
}) {
  const { t } = useTranslation();
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [calendarViewMonth, setCalendarViewMonth] = useState<Date>(new Date());

  const { data: blockedDates = [] } = usePublicFleetBlockedDates(calendarViewMonth);

  const isDateBlocked = (date: Date) => blockedDates.some((d) => isSameDay(d, date));

  // Once a start date is picked, find the first blocked date after it
  // and disable everything from that date onward
  const getMaxSelectableDate = (): Date | undefined => {
    if (!dateRange?.from || dateRange?.to) return undefined;
    const from = dateRange.from;
    const sorted = [...blockedDates]
      .filter((d) => d > from)
      .sort((a, b) => a.getTime() - b.getTime());
    return sorted.length > 0 ? sorted[0] : undefined;
  };

  const maxDate = getMaxSelectableDate();

  const hasEnoughConsecutiveDays = (date: Date, minDays: number): boolean => {
    if (minDays <= 1) return true;
    for (let i = 1; i <= minDays; i++) {
      if (isDateBlocked(addDays(date, i))) return false;
    }
    return true;
  };

  const disabledMatcher = (date: Date): boolean => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (date < today) return true;
    if (isDateBlocked(date)) return true;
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

  const handleSearch = () => {
    if (dateRange?.from && dateRange?.to) {
      onDatesChange(dateRange.from, dateRange.to);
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
          ? t("public.vehicles.noVehiclesForDates")
          : t("public.vehicles.noVehiclesMatchFilters")
        }
      </p>
      <p className="text-muted-foreground mb-6">
        {hasDateFilter 
          ? t("public.vehicles.tryDifferentDates")
          : t("public.vehicles.tryAdjustingCriteria")
        }
      </p>

      {hasDateFilter && (
        <div 
          className="max-w-lg mx-auto p-6 rounded-xl mb-6"
          style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}
        >
          <h3 className="font-semibold mb-4 flex items-center justify-center gap-2">
            <RefreshCw className="h-4 w-4" />
            {t("public.vehicles.chooseDifferentDates")}
          </h3>
          
          {/* Inline range calendar — no popover needed */}
          <div className="flex justify-center mb-4">
            <DayPicker
              mode="range"
              defaultMonth={new Date()}
              selected={dateRange}
              onSelect={(range) => {
                // When clicking the same "from" date again (DayPicker deselects), treat as same-day booking
                if (!range && dateRange?.from && !dateRange?.to) {
                  setDateRange({ from: dateRange.from, to: dateRange.from });
                  return;
                }
                if (!range) { setDateRange(undefined); return; }
                if (!range.from) { setDateRange(undefined); return; }
                
                // If user already had a complete range and clicks again, start fresh
                if (dateRange?.from && dateRange?.to && range.from && !range.to) {
                  setDateRange({ from: range.from, to: undefined });
                  return;
                }
                
                if (range.to) {
                  const rangeStart = range.from!.getTime();
                  const rangeEnd = range.to.getTime();
                  const hasBlockedInRange = blockedDates.some((bd) => {
                    const t = bd.getTime();
                    return t >= rangeStart && t <= rangeEnd;
                  });
                  if (hasBlockedInRange) {
                    setDateRange({ from: range.from, to: undefined });
                    return;
                  }
                }
                setDateRange(range);
              }}
              numberOfMonths={1}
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
          </div>

          {blockedDates.length > 0 && (
            <div className="flex justify-center mb-3">
              <CalendarBlockedLegend />
            </div>
          )}

          {dateRange?.from && (
            <p className="text-sm text-muted-foreground mb-3">
              {dateRange.to ? (
                <>{format(dateRange.from, "MMM d, yyyy")} — {format(dateRange.to, "MMM d, yyyy")}</>
              ) : (
                <>{format(dateRange.from, "MMM d, yyyy")} — {t("public.vehicles.selectDate", "select return date")}</>
              )}
            </p>
          )}

          <Button 
            onClick={handleSearch}
            disabled={!dateRange?.from || !dateRange?.to}
            className="w-full"
            style={{ 
              backgroundColor: `hsl(var(--dynamic-accent, var(--accent)))`,
              color: `hsl(var(--dynamic-accent-foreground, var(--accent-foreground)))`
            }}
          >
            {t("public.vehicles.searchAvailable")}
          </Button>
        </div>
      )}

      <Button onClick={onClearFilters} variant="outline">
        {t("public.vehicles.clearAllFilters")}
      </Button>
    </div>
  );
}