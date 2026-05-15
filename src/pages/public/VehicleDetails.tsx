import { useState, useEffect } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { isSameDay } from "date-fns";
import { useBasePath } from "@/hooks/use-base-path";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { PriceSummary } from "@/components/booking/PriceSummary";
import { AvailabilityCalendar } from "@/components/booking/AvailabilityCalendar";
import { TimeSelect } from "@/components/booking/TimeSelect";
import { usePublicCarModel, useCarModelAvailability, usePublicLocations } from "@/hooks/use-public-data";
import { SelfPickupAddressSelector } from "@/components/booking/SelfPickupAddressSelector";
import { useCurrency } from "@/hooks/use-currency";
import { useSettings } from "@/hooks/use-settings";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { 
  Car, 
  Users, 
  Fuel, 
  Briefcase,
  Check,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Calendar,
  Shield,
  MapPin
} from "lucide-react";
import { calculateRentalDays } from "@/lib/pricing-utils";
import { toast } from "sonner";
import { toLocalDateString, parseCalendarDate, combineDateAndTime } from "@/lib/date-time-utils";
import { DateRange } from "react-day-picker";
import { useTranslation } from "react-i18next";

export default function VehicleDetails() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const basePath = useBasePath();

  const pickupDateParam = searchParams.get("pickup");
  const returnDateParam = searchParams.get("return");
  const locationParam = searchParams.get("location");
  const returnLocationParam = searchParams.get("returnLocation");
  const pickupTimeParam = searchParams.get("pickupTime") || "09:00";
  const returnTimeParam = searchParams.get("returnTime") || "09:00";

  const [pickupTime, setPickupTime] = useState(pickupTimeParam);
  const [returnTime, setReturnTime] = useState(returnTimeParam);
  const [pickupLocation, setPickupLocation] = useState(locationParam || "");
  const [returnLocation, setReturnLocation] = useState(returnLocationParam || locationParam || "");
  const [pickupLocationDetails, setPickupLocationDetails] = useState("");
  const [differentReturnLocation, setDifferentReturnLocation] = useState(() => {
    return !!(returnLocationParam && returnLocationParam !== locationParam);
  });
  const [dateRange, setDateRange] = useState<DateRange | undefined>(() => {
    if (pickupDateParam && returnDateParam) {
      return { from: parseCalendarDate(pickupDateParam), to: parseCalendarDate(returnDateParam) };
    }
    return undefined;
  });

  const { data: carModel, isLoading } = usePublicCarModel(id);
  const { data: locations } = usePublicLocations();

  // Auto-fill return location when pickup changes and toggle is off
  useEffect(() => {
    if (pickupLocation && !differentReturnLocation) {
      setReturnLocation(pickupLocation);
    }
  }, [pickupLocation, differentReturnLocation]);

  const selectedPickupLocationData = locations?.find((l) => l.id === pickupLocation);
  const effectiveReturnLocation = differentReturnLocation ? returnLocation : pickupLocation;
  const selectedReturnLocationData = locations?.find((l) => l.id === effectiveReturnLocation);
  const isSelfPickup = selectedPickupLocationData?.is_self_pickup;
  const selfPickupAddresses = (Array.isArray(selectedPickupLocationData?.self_pickup_addresses) ? selectedPickupLocationData.self_pickup_addresses : []) as { label: string; address: string }[];
  const showPickupAddressInput = selectedPickupLocationData?.requires_customer_address && !isSelfPickup;
  const showReturnAddressInput = selectedReturnLocationData?.requires_customer_address && effectiveReturnLocation !== pickupLocation && !selectedReturnLocationData?.is_self_pickup;
  const locationAddressMissing = (showPickupAddressInput && !pickupLocationDetails.trim()) || (isSelfPickup && selfPickupAddresses.length > 1 && !pickupLocationDetails.trim());
  const showReturnToggle = locations && locations.length >= 2;
  const { format: formatCurrency } = useCurrency();
  const { getSetting } = useSettings();
  const cutoffHours = getSetting("modification_cutoff_hours", "24");
  const { data: availability, isLoading: checkingAvailability } = useCarModelAvailability(
    id,
    dateRange?.from ? combineDateAndTime(dateRange.from, pickupTime) : undefined,
    dateRange?.to ? combineDateAndTime(dateRange.to, returnTime) : undefined,
  );

  const gracePeriodHours = parseFloat(getSetting("grace_period_hours", "0"));
  const days = dateRange?.from && dateRange?.to ? calculateRentalDays(combineDateAndTime(dateRange.from, pickupTime), combineDateAndTime(dateRange.to, returnTime), gracePeriodHours) : 0;

  // For same-day bookings, validate return time is at least 1 hour after pickup
  const isSameDayBooking = dateRange?.from && dateRange?.to && isSameDay(dateRange.from, dateRange.to);
  const sameDayTimeValid = (() => {
    if (!isSameDayBooking) return true;
    const [pH, pM] = pickupTime.split(":").map(Number);
    const [rH, rM] = returnTime.split(":").map(Number);
    return (rH * 60 + rM) - (pH * 60 + pM) >= 60;
  })();

  const handleBookNow = () => {
    if (!availability?.availableVehicleId || !dateRange?.from || !dateRange?.to) return;
    if (!sameDayTimeValid) {
      toast.error("For same-day rentals, the return time must be at least 1 hour after pickup time.");
      return;
    }
    const params = new URLSearchParams();
    params.set("vehicleId", availability.availableVehicleId);
    params.set("modelId", id!);
    params.set("pickup", toLocalDateString(dateRange.from));
    params.set("return", toLocalDateString(dateRange.to));
    params.set("pickupTime", pickupTime);
    params.set("returnTime", returnTime);
    if (pickupLocation) params.set("location", pickupLocation);
    if (effectiveReturnLocation) params.set("returnLocation", effectiveReturnLocation);
    if (pickupLocationDetails) params.set("locationDetails", pickupLocationDetails);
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
            <div><Skeleton className="h-80 rounded-2xl" /></div>
          </div>
        </div>
      </PublicLayout>
    );
  }

  if (!carModel) {
    return (
      <PublicLayout>
        <div className="container py-20 text-center">
          <div className="inline-flex items-center justify-center h-20 w-20 rounded-2xl mb-6" style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}>
            <Car className="h-10 w-10 text-muted-foreground" />
          </div>
          <h1 className="text-3xl font-bold mb-4">{t("public.vehicleDetails.vehicleNotFound")}</h1>
          <p className="text-lg text-muted-foreground mb-8 max-w-md mx-auto">{t("public.vehicleDetails.vehicleNotFoundDesc")}</p>
          <Button onClick={() => navigate(`${basePath}/vehicles`)} size="lg" className="rounded-full px-8" style={{ backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`, color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))` }}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t("public.vehicleDetails.browseAllVehicles")}
          </Button>
        </div>
      </PublicLayout>
    );
  }

  const isAvailable = availability?.available ?? false;
  const hasSelectedDates = dateRange?.from && dateRange?.to;

  return (
    <PublicLayout>
      <section className="relative h-[40vh] md:h-[50vh] lg:h-[60vh] overflow-hidden" style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}>
        {carModel.image_url ? (
          <img src={carModel.image_url} alt={`${carModel.brand} ${carModel.model}`} className="w-full h-full object-cover" />
        ) : (
          <div className="flex items-center justify-center h-full"><Car className="h-32 w-32 text-muted-foreground/20" /></div>
        )}
        <div className="absolute inset-0" style={{ background: `linear-gradient(to top, hsl(var(--dynamic-background, var(--background))) 0%, transparent 50%)` }} />
        <Button variant="secondary" size="sm" onClick={() => navigate(`${basePath}/vehicles`)} className="absolute top-6 left-6 rounded-full backdrop-blur-sm" style={{ backgroundColor: `hsl(var(--dynamic-background, var(--background)) / 0.9)` }}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          {t("common.back")}
        </Button>
        {carModel.category && (
          <Badge className="absolute top-6 right-6 text-sm px-4 py-1" style={{ backgroundColor: `hsl(var(--dynamic-accent, var(--accent)))`, color: `hsl(var(--dynamic-accent-foreground, var(--accent-foreground)))` }}>
            {carModel.category}
          </Badge>
        )}
      </section>

      <div className="container py-8 md:py-12 -mt-20 relative">
        <div className="grid lg:grid-cols-3 gap-8 lg:gap-12">
          <div className="lg:col-span-2 space-y-8">
            <div className="rounded-2xl border-2 p-6 md:p-8 shadow-lg" style={{ backgroundColor: `hsl(var(--dynamic-card, var(--card)))`, borderColor: `hsl(var(--dynamic-border, var(--border)))` }}>
              <div className="flex flex-wrap items-center gap-3 mb-3">
                {carModel.year && <span className="text-sm font-medium text-muted-foreground px-3 py-1 bg-muted rounded-full">{carModel.year}</span>}
              </div>
              <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-6">{carModel.brand} {carModel.model}</h1>
              <div className={`grid ${carModel.luggage_capacity != null && carModel.luggage_capacity > 0 ? 'grid-cols-2 md:grid-cols-4' : 'grid-cols-3'} gap-4 md:gap-6`}>
                {carModel.seats && (
                  <div className="text-center p-4 rounded-xl" style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}>
                    <Users className="h-6 w-6 mx-auto mb-2" style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }} />
                    <div className="font-bold text-lg">{carModel.seats}</div>
                    <div className="text-sm text-muted-foreground">{t("public.vehicleDetails.seats")}</div>
                  </div>
                )}
                {carModel.transmission && (
                  <div className="text-center p-4 rounded-xl" style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}>
                    <GearIcon className="h-6 w-6 mx-auto mb-2" style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }} />
                    <div className="font-bold text-lg capitalize">{carModel.transmission}</div>
                    <div className="text-sm text-muted-foreground">{t("public.vehicleDetails.transmission")}</div>
                  </div>
                )}
                {carModel.fuel_type && (
                  <div className="text-center p-4 rounded-xl" style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}>
                    <Fuel className="h-6 w-6 mx-auto mb-2" style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }} />
                    <div className="font-bold text-lg capitalize">{carModel.fuel_type}</div>
                    <div className="text-sm text-muted-foreground">{t("public.vehicleDetails.fuel")}</div>
                  </div>
                )}
                {carModel.luggage_capacity != null && carModel.luggage_capacity > 0 && (
                  <div className="text-center p-4 rounded-xl" style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}>
                    <Briefcase className="h-6 w-6 mx-auto mb-2" style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }} />
                    <div className="font-bold text-lg">{carModel.luggage_capacity}</div>
                    <div className="text-sm text-muted-foreground">Luggage</div>
                  </div>
                )}
              </div>
            </div>

            {carModel.features && carModel.features.length > 0 && (
              <div className="rounded-2xl border-2 p-6 md:p-8" style={{ backgroundColor: `hsl(var(--dynamic-card, var(--card)))`, borderColor: `hsl(var(--dynamic-border, var(--border)))` }}>
                <div className="flex items-center gap-3 mb-6">
                  <div className="h-10 w-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)`, color: `hsl(var(--dynamic-accent, var(--accent)))` }}>
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <h2 className="font-bold text-xl">{t("public.vehicleDetails.featuresAmenities")}</h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {carModel.features.map((feature, index) => (
                    <div key={index} className="flex items-center gap-3 p-3 rounded-xl" style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}>
                      <Check className="h-5 w-5 shrink-0" style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }} />
                      <span className="font-medium">{feature}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl border-2 p-6 md:p-8" style={{ backgroundColor: `hsl(var(--dynamic-card, var(--card)))`, borderColor: `hsl(var(--dynamic-border, var(--border)))` }}>
              <div className="flex items-center gap-3 mb-6">
                <div className="h-10 w-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)`, color: `hsl(var(--dynamic-accent, var(--accent)))` }}>
                  <Calendar className="h-5 w-5" />
                </div>
                <h2 className="font-bold text-xl">{t("public.vehicleDetails.selectYourDates")}</h2>
              </div>
              <AvailabilityCalendar modelId={id!} selectedRange={dateRange} onRangeSelect={setDateRange} />
              <div className="grid grid-cols-2 gap-4 mt-6 pt-6 border-t" style={{ borderColor: `hsl(var(--dynamic-border, var(--border)))` }}>
                <div className="space-y-2">
                  <label className="text-sm font-medium">{t("public.vehicleDetails.pickupTime")}</label>
                  <TimeSelect value={pickupTime} onChange={setPickupTime} />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">{t("public.vehicleDetails.returnTime")}</label>
                  <TimeSelect value={returnTime} onChange={setReturnTime} />
                </div>
              </div>

              {/* Location Selection */}
              {locations && locations.length > 0 && (
                <div className="mt-6 pt-6 border-t" style={{ borderColor: `hsl(var(--dynamic-border, var(--border)))` }}>
                  <div className="space-y-4">
                    <div className="space-y-2">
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
                          {locations.map((location) => (
                            <SelectItem key={location.id} value={location.id}>
                              {location.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {showPickupAddressInput && (
                        <Input
                          placeholder={t("booking.searchForm.enterLocation")}
                          value={pickupLocationDetails}
                          onChange={(e) => setPickupLocationDetails(e.target.value)}
                          className="mt-2"
                        />
                      )}
                      {isSelfPickup && selfPickupAddresses.length > 0 && (
                        <div className="mt-2">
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
                            />
                          )}
                        </div>
                      )}
                    </div>

                    {showReturnToggle && (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          <Switch
                            id="different-return-location"
                            checked={differentReturnLocation}
                            onCheckedChange={(checked) => {
                              setDifferentReturnLocation(checked);
                              if (!checked) setReturnLocation(pickupLocation);
                            }}
                          />
                          <label htmlFor="different-return-location" className="text-sm cursor-pointer">
                            {t("booking.searchForm.differentReturnLocation")}
                          </label>
                        </div>

                        {differentReturnLocation && (
                          <div className="space-y-2">
                            <label className="text-sm font-medium">{t("booking.searchForm.returnLocation")}</label>
                            <Select value={returnLocation} onValueChange={setReturnLocation}>
                              <SelectTrigger className="w-full">
                                <div className="flex items-center gap-2 flex-1 min-w-0">
                                  <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
                                  <SelectValue placeholder={t("booking.searchForm.anyLocation")} />
                                </div>
                              </SelectTrigger>
                              <SelectContent>
                                {locations.map((location) => (
                                  <SelectItem key={location.id} value={location.id}>
                                    {location.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {showReturnAddressInput && (
                              <Input
                                placeholder={t("booking.searchForm.enterLocation")}
                                className="mt-2"
                              />
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-1">
            <div className="sticky top-24 space-y-6">
              <div className="rounded-2xl border-2 overflow-hidden shadow-lg" style={{ backgroundColor: `hsl(var(--dynamic-card, var(--card)))`, borderColor: `hsl(var(--dynamic-border, var(--border)))` }}>
                <div className="p-6" style={{ background: `linear-gradient(135deg, hsl(var(--dynamic-primary, var(--primary))) 0%, hsl(var(--dynamic-accent, var(--accent))) 100%)` }}>
                  <div className="text-center">
                    <div className="text-sm font-medium mb-1" style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.8)` }}>{t("public.vehicleDetails.startingFrom")}</div>
                    <div className="text-4xl font-bold" style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}>
                      {formatCurrency(carModel.daily_rate)}
                      <span className="text-lg font-normal opacity-80">/{t("common.day")}</span>
                    </div>
                  </div>
                </div>
                <div className="p-6">
                  <PriceSummary dailyRate={carModel.daily_rate} days={days || 1} deposit={carModel.deposit_amount || 0} />
                </div>
              </div>

              {hasSelectedDates && (
                <div className={`flex items-center gap-3 p-4 rounded-xl ${checkingAvailability ? "bg-muted" : isAvailable ? "" : "bg-destructive/10"}`}
                  style={isAvailable && !checkingAvailability ? { backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)`, color: `hsl(var(--dynamic-accent, var(--accent)))` } : {}}>
                  {checkingAvailability ? (
                    <span className="text-sm">{t("public.vehicleDetails.checkingAvailability")}</span>
                  ) : isAvailable ? (
                    <><Check className="h-5 w-5" /><span className="font-medium">{t("public.vehicleDetails.availableForDates")}</span></>
                  ) : (
                    <span className="text-sm font-medium text-destructive">{t("public.vehicleDetails.notAvailableForDates")}</span>
                  )}
                </div>
              )}

              {isSameDayBooking && !sameDayTimeValid && (
                <p className="text-sm text-destructive text-center">
                  Return time must be at least 1 hour after pickup time for same-day rentals.
                </p>
              )}

              <Button onClick={handleBookNow} size="lg" className="w-full h-14 text-lg rounded-xl font-semibold shadow-lg hover:shadow-xl transition-all hover:scale-[1.02]"
                disabled={!hasSelectedDates || !isAvailable || locationAddressMissing || !sameDayTimeValid}
                style={{ backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`, color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))` }}>
                {!hasSelectedDates ? t("public.vehicleDetails.selectDatesToBook") : !isAvailable ? t("public.vehicleDetails.notAvailable") : (<>{t("public.vehicleDetails.continueToCheckout")}<ArrowRight className="ml-2 h-5 w-5" /></>)}
              </Button>

              {!hasSelectedDates && <p className="text-sm text-center text-muted-foreground">{t("public.vehicleDetails.useCalendar")}</p>}

              <div className="rounded-xl p-4 space-y-3" style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}>
                <div className="flex items-center gap-3 text-sm">
                  <Shield className="h-5 w-5 shrink-0" style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }} />
                  <span>{t("public.vehicleDetails.freeCancellation", { hours: cutoffHours })}</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Check className="h-5 w-5 shrink-0" style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }} />
                  <span>{t("public.vehicleDetails.noHiddenFees")}</span>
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