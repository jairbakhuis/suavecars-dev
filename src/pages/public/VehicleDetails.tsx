import { useState } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useTenant } from "@/contexts/TenantContext";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { PriceSummary } from "@/components/booking/PriceSummary";
import { AvailabilityCalendar } from "@/components/booking/AvailabilityCalendar";
import { TimeSelect } from "@/components/booking/TimeSelect";
import { usePublicCarModel, useCarModelAvailability } from "@/hooks/use-public-data";
import { useCurrency } from "@/hooks/use-currency";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Car, 
  Users, 
  Fuel, 
  Check,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Calendar,
  Shield
} from "lucide-react";
import { differenceInDays } from "date-fns";
import { DateRange } from "react-day-picker";

export default function VehicleDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { tenantSlug } = useTenant();
  const basePath = tenantSlug ? `/t/${tenantSlug}` : "";

  // Get dates from URL params (passed from vehicles listing)
  const pickupDateParam = searchParams.get("pickup");
  const returnDateParam = searchParams.get("return");
  const locationParam = searchParams.get("location");
  const pickupTimeParam = searchParams.get("pickupTime") || "09:00";
  const returnTimeParam = searchParams.get("returnTime") || "09:00";

  const [pickupTime, setPickupTime] = useState(pickupTimeParam);
  const [returnTime, setReturnTime] = useState(returnTimeParam);

  const [dateRange, setDateRange] = useState<DateRange | undefined>(() => {
    if (pickupDateParam && returnDateParam) {
      return {
        from: new Date(pickupDateParam),
        to: new Date(returnDateParam),
      };
    }
    return undefined;
  });

  const { data: carModel, isLoading } = usePublicCarModel(id);
  const { format: formatCurrency } = useCurrency();
  const { data: availability, isLoading: checkingAvailability } = useCarModelAvailability(
    id,
    dateRange?.from,
    dateRange?.to
  );

  const days = dateRange?.from && dateRange?.to 
    ? differenceInDays(dateRange.to, dateRange.from) || 1 
    : 0;

  const handleBookNow = () => {
    if (!availability?.availableVehicleId || !dateRange?.from || !dateRange?.to) return;
    
    const params = new URLSearchParams();
    params.set("vehicleId", availability.availableVehicleId);
    params.set("modelId", id!);
    params.set("pickup", dateRange.from.toISOString());
    params.set("return", dateRange.to.toISOString());
    params.set("pickupTime", pickupTime);
    params.set("returnTime", returnTime);
    if (locationParam) params.set("location", locationParam);
    navigate(`${basePath}/checkout?${params.toString()}`);
  };

  if (isLoading) {
    return (
      <PublicLayout>
        <div className="container py-8">
          <div className="grid lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-6">
              <Skeleton className="aspect-[16/9] rounded-2xl" />
              <Skeleton className="h-10 w-64" />
              <Skeleton className="h-24 w-full rounded-2xl" />
            </div>
            <div>
              <Skeleton className="h-80 rounded-2xl" />
            </div>
          </div>
        </div>
      </PublicLayout>
    );
  }

  if (!carModel) {
    return (
      <PublicLayout>
        <div className="container py-20 text-center">
          <div 
            className="inline-flex items-center justify-center h-20 w-20 rounded-2xl mb-6"
            style={{ 
              backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))`,
            }}
          >
            <Car className="h-10 w-10 text-muted-foreground" />
          </div>
          <h1 className="text-3xl font-bold mb-4">Vehicle Not Found</h1>
          <p className="text-lg text-muted-foreground mb-8 max-w-md mx-auto">
            The vehicle you're looking for doesn't exist or is no longer available.
          </p>
          <Button 
            onClick={() => navigate(`${basePath}/vehicles`)}
            size="lg"
            className="rounded-full px-8"
            style={{ 
              backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
              color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
            }}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Browse All Vehicles
          </Button>
        </div>
      </PublicLayout>
    );
  }

  const isAvailable = availability?.available ?? false;
  const hasSelectedDates = dateRange?.from && dateRange?.to;

  return (
    <PublicLayout>
      {/* Hero Image Section */}
      <section 
        className="relative h-[40vh] md:h-[50vh] lg:h-[60vh] overflow-hidden"
        style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}
      >
        {carModel.image_url ? (
          <img
            src={carModel.image_url}
            alt={`${carModel.brand} ${carModel.model}`}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="flex items-center justify-center h-full">
            <Car className="h-32 w-32 text-muted-foreground/20" />
          </div>
        )}
        
        {/* Gradient overlay */}
        <div 
          className="absolute inset-0"
          style={{ 
            background: `linear-gradient(to top, hsl(var(--dynamic-background, var(--background))) 0%, transparent 50%)`
          }}
        />

        {/* Back button */}
        <Button
          variant="secondary"
          size="sm"
          onClick={() => navigate(`${basePath}/vehicles`)}
          className="absolute top-6 left-6 rounded-full backdrop-blur-sm"
          style={{ 
            backgroundColor: `hsl(var(--dynamic-background, var(--background)) / 0.9)`,
          }}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Button>

        {/* Category badge */}
        {carModel.category && (
          <Badge 
            className="absolute top-6 right-6 text-sm px-4 py-1"
            style={{ 
              backgroundColor: `hsl(var(--dynamic-accent, var(--accent)))`,
              color: `hsl(var(--dynamic-accent-foreground, var(--accent-foreground)))`
            }}
          >
            {carModel.category}
          </Badge>
        )}
      </section>

      <div className="container py-8 md:py-12 -mt-20 relative">
        <div className="grid lg:grid-cols-3 gap-8 lg:gap-12">
          {/* Main content */}
          <div className="lg:col-span-2 space-y-8">
            {/* Title Card */}
            <div 
              className="rounded-2xl border-2 p-6 md:p-8 shadow-lg"
              style={{ 
                backgroundColor: `hsl(var(--dynamic-card, var(--card)))`,
                borderColor: `hsl(var(--dynamic-border, var(--border)))`
              }}
            >
              <div className="flex flex-wrap items-center gap-3 mb-3">
                {carModel.year && (
                  <span className="text-sm font-medium text-muted-foreground px-3 py-1 bg-muted rounded-full">
                    {carModel.year}
                  </span>
                )}
              </div>
              <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-6">
                {carModel.brand} {carModel.model}
              </h1>
              
              {/* Specs grid */}
              <div className="grid grid-cols-3 gap-4 md:gap-6">
                {carModel.seats && (
                  <div 
                    className="text-center p-4 rounded-xl"
                    style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}
                  >
                    <Users 
                      className="h-6 w-6 mx-auto mb-2"
                      style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }}
                    />
                    <div className="font-bold text-lg">{carModel.seats}</div>
                    <div className="text-sm text-muted-foreground">Seats</div>
                  </div>
                )}
                {carModel.transmission && (
                  <div 
                    className="text-center p-4 rounded-xl"
                    style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}
                  >
                    <GearIcon 
                      className="h-6 w-6 mx-auto mb-2"
                      style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }}
                    />
                    <div className="font-bold text-lg capitalize">{carModel.transmission}</div>
                    <div className="text-sm text-muted-foreground">Transmission</div>
                  </div>
                )}
                {carModel.fuel_type && (
                  <div 
                    className="text-center p-4 rounded-xl"
                    style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}
                  >
                    <Fuel 
                      className="h-6 w-6 mx-auto mb-2"
                      style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }}
                    />
                    <div className="font-bold text-lg capitalize">{carModel.fuel_type}</div>
                    <div className="text-sm text-muted-foreground">Fuel</div>
                  </div>
                )}
              </div>
            </div>

            {/* Features */}
            {carModel.features && carModel.features.length > 0 && (
              <div 
                className="rounded-2xl border-2 p-6 md:p-8"
                style={{ 
                  backgroundColor: `hsl(var(--dynamic-card, var(--card)))`,
                  borderColor: `hsl(var(--dynamic-border, var(--border)))`
                }}
              >
                <div className="flex items-center gap-3 mb-6">
                  <div 
                    className="h-10 w-10 rounded-xl flex items-center justify-center"
                    style={{ 
                      backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)`,
                      color: `hsl(var(--dynamic-accent, var(--accent)))`
                    }}
                  >
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <h2 className="font-bold text-xl">Features & Amenities</h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {carModel.features.map((feature, index) => (
                    <div 
                      key={index} 
                      className="flex items-center gap-3 p-3 rounded-xl"
                      style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}
                    >
                      <Check 
                        className="h-5 w-5 shrink-0" 
                        style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }}
                      />
                      <span className="font-medium">{feature}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Availability Calendar */}
            <div 
              className="rounded-2xl border-2 p-6 md:p-8"
              style={{ 
                backgroundColor: `hsl(var(--dynamic-card, var(--card)))`,
                borderColor: `hsl(var(--dynamic-border, var(--border)))`
              }}
            >
              <div className="flex items-center gap-3 mb-6">
                <div 
                  className="h-10 w-10 rounded-xl flex items-center justify-center"
                  style={{ 
                    backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)`,
                    color: `hsl(var(--dynamic-accent, var(--accent)))`
                  }}
                >
                  <Calendar className="h-5 w-5" />
                </div>
                <h2 className="font-bold text-xl">Select Your Dates</h2>
              </div>
              <AvailabilityCalendar
                modelId={id!}
                selectedRange={dateRange}
                onRangeSelect={setDateRange}
              />

              {/* Time selectors */}
              <div className="grid grid-cols-2 gap-4 mt-6 pt-6 border-t" style={{ borderColor: `hsl(var(--dynamic-border, var(--border)))` }}>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Pickup Time</label>
                  <TimeSelect value={pickupTime} onChange={setPickupTime} />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Return Time</label>
                  <TimeSelect value={returnTime} onChange={setReturnTime} />
                </div>
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <div className="lg:col-span-1">
            <div className="sticky top-24 space-y-6">
              {/* Price Summary Card */}
              <div 
                className="rounded-2xl border-2 overflow-hidden shadow-lg"
                style={{ 
                  backgroundColor: `hsl(var(--dynamic-card, var(--card)))`,
                  borderColor: `hsl(var(--dynamic-border, var(--border)))`
                }}
              >
                <div 
                  className="p-6"
                  style={{ 
                    background: `linear-gradient(135deg, hsl(var(--dynamic-primary, var(--primary))) 0%, hsl(var(--dynamic-accent, var(--accent))) 100%)`
                  }}
                >
                  <div className="text-center">
                    <div 
                      className="text-sm font-medium mb-1"
                      style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.8)` }}
                    >
                      Starting from
                    </div>
                    <div 
                      className="text-4xl font-bold"
                      style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}
                    >
                      {formatCurrency(carModel.daily_rate)}
                      <span className="text-lg font-normal opacity-80">/day</span>
                    </div>
                  </div>
                </div>
                
                <div className="p-6">
                  <PriceSummary
                    dailyRate={carModel.daily_rate}
                    days={days || 1}
                    deposit={carModel.deposit_amount || 0}
                  />
                </div>
              </div>

              {/* Availability status */}
              {hasSelectedDates && (
                <div 
                  className={`flex items-center gap-3 p-4 rounded-xl ${
                    checkingAvailability 
                      ? "bg-muted" 
                      : isAvailable 
                        ? "" 
                        : "bg-destructive/10"
                  }`}
                  style={isAvailable && !checkingAvailability ? { 
                    backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)`,
                    color: `hsl(var(--dynamic-accent, var(--accent)))`
                  } : {}}
                >
                  {checkingAvailability ? (
                    <span className="text-sm">Checking availability...</span>
                  ) : isAvailable ? (
                    <>
                      <Check className="h-5 w-5" />
                      <span className="font-medium">Available for your dates!</span>
                    </>
                  ) : (
                    <span className="text-sm font-medium text-destructive">Not available for these dates</span>
                  )}
                </div>
              )}

              {/* Book Now Button */}
              <Button
                onClick={handleBookNow}
                size="lg"
                className="w-full h-14 text-lg rounded-xl font-semibold shadow-lg hover:shadow-xl transition-all hover:scale-[1.02]"
                disabled={!hasSelectedDates || !isAvailable}
                style={{ 
                  backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
                  color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
                }}
              >
                {!hasSelectedDates
                  ? "Select Dates to Book"
                  : !isAvailable
                  ? "Not Available"
                  : (
                    <>
                      Continue to Checkout
                      <ArrowRight className="ml-2 h-5 w-5" />
                    </>
                  )}
              </Button>

              {!hasSelectedDates && (
                <p className="text-sm text-center text-muted-foreground">
                  Use the calendar to select your rental dates
                </p>
              )}

              {/* Trust badges */}
              <div 
                className="rounded-xl p-4 space-y-3"
                style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}
              >
                <div className="flex items-center gap-3 text-sm">
                  <Shield 
                    className="h-5 w-5 shrink-0"
                    style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }}
                  />
                  <span>Free cancellation up to 24h before pickup</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Check 
                    className="h-5 w-5 shrink-0"
                    style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }}
                  />
                  <span>No hidden fees - all inclusive pricing</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}

function GearIcon({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 7h-9" />
      <path d="M14 17H5" />
      <circle cx="17" cy="17" r="3" />
      <circle cx="7" cy="7" r="3" />
    </svg>
  );
}
