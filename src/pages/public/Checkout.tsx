import { useState, useMemo } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useTenant } from "@/contexts/TenantContext";
import { useBasePath } from "@/hooks/use-base-path";
import { format } from "date-fns";
import { formatReservationDateTime } from "@/lib/date-time-utils";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { BookingSteps } from "@/components/booking/BookingSteps";
import { CustomerForm, CustomerFormData } from "@/components/booking/CustomerForm";
import { ExtrasSelector } from "@/components/booking/ExtrasSelector";
import { PriceSummary } from "@/components/booking/PriceSummary";
import { CouponInput } from "@/components/coupons/CouponInput";
import { CouponValidationResult } from "@/lib/coupon-utils";
import { useDisplayCurrency } from "@/contexts/DisplayCurrencyContext";
import { 
  usePublicVehicle, 
  usePublicExtras, 
  usePublicLocations,
  useVehicleAvailability 
} from "@/hooks/use-public-data";
import { useBusinessSettings } from "@/hooks/use-settings";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Car, CalendarIcon, MapPin, Building2, CreditCard } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { calculateRentalDays, calculateTax } from "@/lib/pricing-utils";


export default function Checkout() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { tenantSlug, tenantId } = useTenant();
  const basePath = useBasePath();

  const CHECKOUT_STEPS = [
    { title: t("public.checkout.addOns"), description: t("public.checkout.optionalExtras") },
    { title: t("public.checkout.yourDetails"), description: t("public.checkout.contactInfo") },
    { title: t("public.checkout.review"), description: t("public.checkout.confirmBooking") },
  ];

  const vehicleId = searchParams.get("vehicleId");
  const pickupTime = searchParams.get("pickupTime") || "09:00";
  const returnTime = searchParams.get("returnTime") || "09:00";
  const locationId = searchParams.get("location") || undefined;
  const returnLocationParam = searchParams.get("returnLocation") || undefined;
  const quoteToken = searchParams.get("quote_token") || undefined;

  const pickupDate = useMemo(() => {
    const raw = searchParams.get("pickup");
    if (!raw) return undefined;
    // Parse calendar date (YYYY-MM-DD) safely, combine with time as UTC
    const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return undefined;
    const [h, m] = pickupTime.split(":").map(Number);
    return new Date(Date.UTC(parseInt(match[1]), parseInt(match[2]) - 1, parseInt(match[3]), h, m, 0, 0));
  }, [searchParams, pickupTime]);

  const returnDate = useMemo(() => {
    const raw = searchParams.get("return");
    if (!raw) return undefined;
    const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return undefined;
    const [h, m] = returnTime.split(":").map(Number);
    return new Date(Date.UTC(parseInt(match[1]), parseInt(match[2]) - 1, parseInt(match[3]), h, m, 0, 0));
  }, [searchParams, returnTime]);

  const [currentStep, setCurrentStep] = useState(1);
  const [customerData, setCustomerData] = useState<CustomerFormData | null>(null);
  const [selectedExtras, setSelectedExtras] = useState<string[]>([]);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pickupLocationDetails, setPickupLocationDetails] = useState(searchParams.get("locationDetails") || "");
  const [returnLocationId, setReturnLocationId] = useState<string>(returnLocationParam || locationId || "");
  const [sameAsPickup, setSameAsPickup] = useState(!returnLocationParam || returnLocationParam === locationId);
  const [hasSeparateBiller, setHasSeparateBiller] = useState(false);
  const [billerName, setBillerName] = useState("");
  const [billerEmail, setBillerEmail] = useState("");
  const [billerAddress, setBillerAddress] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponValidationResult | null>(null);
  const [localAddress, setLocalAddress] = useState("");

  const { data: vehicle, isLoading: vehicleLoading } = usePublicVehicle(vehicleId || undefined);
  const { data: extras, isLoading: extrasLoading } = usePublicExtras();
  const { data: locations } = usePublicLocations();
  const { data: isAvailable } = useVehicleAvailability(vehicleId || undefined, pickupDate, returnDate);
  const { data: settings = [] } = useBusinessSettings();
  const minimumAge = parseInt(settings.find((s) => s.key === "minimum_age")?.value || "0") || null;
  const licenseRequired = settings.find((s) => s.key === "license_required")?.value === "true";
  const [isPayNowLoading, setIsPayNowLoading] = useState(false);

  const depositEnabled = settings.find((s) => s.key === "deposit_enabled")?.value === "true";
  const globalDepositAmount = depositEnabled
    ? parseFloat(settings.find((s) => s.key === "deposit_amount")?.value || "0")
    : 0;
  const downpaymentEnabled = settings.find((s) => s.key === "downpayment_enabled")?.value === "true";
  const taxRate = parseFloat(settings.find((s) => s.key === "tax_rate")?.value || "0");
  const ratesIncludeTax = settings.find((s) => s.key === "rates_include_tax")?.value === "true";
  const displayCtx = useDisplayCurrency();
  const enabledPaymentMethods = settings.find((s) => s.key === "enabled_payment_methods")?.value || "";
  const stripePaymentEnabled = enabledPaymentMethods.includes("stripe");

  const gracePeriodHours = parseFloat(settings.find((s) => s.key === "grace_period_hours")?.value || "0");
  const days = pickupDate && returnDate ? calculateRentalDays(pickupDate, returnDate, gracePeriodHours) : 1;
  const selectedLocation = locations?.find((l) => l.id === locationId);
  const effectiveReturnLocationId = sameAsPickup ? locationId : returnLocationId;
  const selectedReturnLocation = locations?.find((l) => l.id === effectiveReturnLocationId);

  // Calculate extras pricing
  const extrasWithPrices = useMemo(() => {
    if (!extras) return [];
    return selectedExtras.map((extraId) => {
      const extra = extras.find((e) => e.id === extraId);
      if (!extra) return null;
      const price = extra.flat_fee && extra.flat_fee > 0 
        ? extra.flat_fee 
        : extra.daily_rate * days;
      return { name: extra.name, price };
    }).filter(Boolean) as { name: string; price: number }[];
  }, [extras, selectedExtras, days]);

  const handleExtraToggle = (extraId: string) => {
    setSelectedExtras((prev) =>
      prev.includes(extraId)
        ? prev.filter((id) => id !== extraId)
        : [...prev, extraId]
    );
  };

  const handleCustomerSubmit = (data: CustomerFormData) => {
    setCustomerData(data);
    setCurrentStep(3);
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    } else {
      navigate(-1);
    }
  };

  const handleContinue = () => {
    setCurrentStep(currentStep + 1);
  };

  const generateReservationNumber = () => {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `RES-${timestamp}-${random}`;
  };

  const generateContractNumber = () => {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `CON-${timestamp}-${random}`;
  };

  const generateInvoiceNumber = () => {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `INV-${timestamp}-${random}`;
  };

  const locationRequiresAddress = (selectedLocation?.requires_customer_address && !selectedLocation?.is_self_pickup) ?? false;
  const isSelfPickup = selectedLocation?.is_self_pickup ?? false;
  const selfPickupAddresses = (Array.isArray(selectedLocation?.self_pickup_addresses) ? selectedLocation.self_pickup_addresses : []) as { label: string; address: string }[];
  const locationAddressMissing = locationRequiresAddress && !pickupLocationDetails.trim();

  const validateBooking = (): boolean => {
    if (!customerData || !vehicle || !pickupDate || !returnDate) return false;

    // Prevent bookings where pickup date/time has already passed
    const now = new Date();
    if (pickupDate.getTime() < now.getTime()) {
      toast.error(t("public.checkout.pickupTimeInPast", "The selected pickup date and time has already passed. Please choose a future time."));
      return false;
    }

    const diffMs = returnDate.getTime() - pickupDate.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);
    if (diffHours < 4) {
      toast.error(t("public.checkout.minimumRentalDuration", "Minimum rental duration is 4 hours."));
      return false;
    }
    const minDaysSetting = parseInt(settings.find((s) => s.key === "min_reservation_days")?.value || "1");
    if (minDaysSetting > 1 && days < minDaysSetting) {
      toast.error(t("public.checkout.minimumDaysRequired", "Minimum reservation is {{days}} days.", { days: minDaysSetting }));
      return false;
    }
    if (locationAddressMissing) {
      toast.error(t("public.checkout.locationDetailsRequired", "Please enter your address or hotel name for the selected pickup location."));
      return false;
    }
    return true;
  };

  const createBookingRecords = async (): Promise<{ reservationId: string; contractId: string; invoiceId: string; totalAmount: number } | null> => {
    if (!customerData || !vehicle || !pickupDate || !returnDate) return null;

    const createId = () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const cryptoObj: any = (globalThis as any).crypto;

      if (cryptoObj?.randomUUID) {
        return cryptoObj.randomUUID() as string;
      }

      if (cryptoObj?.getRandomValues) {
        const bytes = new Uint8Array(16);
        cryptoObj.getRandomValues(bytes);
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        const hex = Array.from(bytes)
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
      }

      throw new Error('Your browser does not support secure random number generation. Please use a modern browser.');
    };

    let clientId: string | null = null;

    // Look up existing client by name + DOB within the same tenant using secure RPC
    if (customerData.firstName && customerData.lastName && customerData.dateOfBirth && tenantId) {
      const dobStr = customerData.dateOfBirth instanceof Date 
        ? customerData.dateOfBirth.toISOString().split("T")[0] 
        : customerData.dateOfBirth;
      const { data: existingId, error: findClientError } = await supabase
        .rpc("lookup_client_id", {
          _first_name: customerData.firstName,
          _last_name: customerData.lastName,
          _date_of_birth: dobStr,
          _tenant_id: tenantId,
        } as any);

      if (findClientError) {
        console.warn("Client lookup failed (will create new client):", findClientError);
      } else {
        clientId = existingId ?? null;
      }
    }

    // Upload driver license image if provided (bucket is private - store file path)
    let driverLicenseImageUrl: string | null = null;
    const newClientId = createId();
    const targetClientId = clientId || newClientId;
    if (customerData.driverLicenseImage) {
      const fileExt = customerData.driverLicenseImage.name.split(".").pop();
      const filePath = `${tenantId || "general"}/${targetClientId}/license.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from("driver-license-images")
        .upload(filePath, customerData.driverLicenseImage, { upsert: true });
      if (uploadError) {
        console.error("License image upload failed:", uploadError);
      } else {
        driverLicenseImageUrl = filePath;
      }
    }

    if (!clientId) {
      clientId = newClientId;

      const { error: clientError } = await supabase.from("clients").insert({
        id: clientId,
        first_name: customerData.firstName,
        last_name: customerData.lastName,
        email: customerData.email,
        phone: customerData.phone,
        address: customerData.address || null,
        city: customerData.city || null,
        country: customerData.country || null,
        notes: customerData.notes || null,
        communication_preference: customerData.communicationPreference || "email",
        driver_license_number: customerData.driverLicenseNumber || null,
        driver_license_expiry: customerData.driverLicenseExpiry
          ? customerData.driverLicenseExpiry.toISOString().split("T")[0]
          : null,
        driver_license_image_url: driverLicenseImageUrl,
        date_of_birth: customerData.dateOfBirth
          ? (customerData.dateOfBirth instanceof Date ? customerData.dateOfBirth.toISOString().split("T")[0] : customerData.dateOfBirth)
          : null,
        ...(tenantId ? { tenant_id: tenantId } : {}),
      });

      if (clientError) throw clientError;
    } else {
      const { error: updateError } = await supabase.rpc("public_update_client_booking", {
        _client_id: clientId,
        _tenant_id: tenantId!,
        _first_name: customerData.firstName,
        _last_name: customerData.lastName,
        _phone: customerData.phone,
        _address: customerData.address || null,
        _city: customerData.city || null,
        _country: customerData.country || null,
        _communication_preference: customerData.communicationPreference || "email",
        _driver_license_number: customerData.driverLicenseNumber || null,
        _driver_license_expiry: customerData.driverLicenseExpiry
          ? customerData.driverLicenseExpiry.toISOString().split("T")[0]
          : null,
        _driver_license_image_url: driverLicenseImageUrl,
      });

      if (updateError) {
        console.warn("Failed to update existing client:", updateError);
      }
    }

    const dailyRate = vehicle.car_model!.daily_rate;
    const weeklyDiscountPct = vehicle.car_model!.weekly_discount_percentage;
    const monthlyDiscountPct = vehicle.car_model!.monthly_discount_percentage;
    const { calculateTieredPricing } = await import("@/lib/pricing-utils");
    const tiered = calculateTieredPricing(days, { dailyRate, weeklyDiscountPct, monthlyDiscountPct });
    const rentalTotal = tiered.rentalTotal;
    const extrasTotal = extrasWithPrices.reduce((sum, e) => sum + e.price, 0);
    const pickupFee = selectedLocation?.pickup_fee || 0;
    const subtotalAmount = rentalTotal + extrasTotal + pickupFee;
    const couponDiscountAmount = appliedCoupon?.valid ? (appliedCoupon.discount_amount || 0) : 0;
    // Tax only applies to taxable items (rental + extras), NOT fees
    const taxableAmount = Math.max(0, rentalTotal + extrasTotal - couponDiscountAmount);
    const nonTaxableAmount = pickupFee;
    const taxResult = calculateTax(taxableAmount, taxRate, ratesIncludeTax);
    const taxAmount = taxResult.taxAmount;
    const totalAmount = ratesIncludeTax
      ? taxableAmount + nonTaxableAmount
      : taxResult.total + nonTaxableAmount;

    const reservationId = createId();
    const reservationNumber = generateReservationNumber();
    const dobValue = customerData.dateOfBirth
      ? (customerData.dateOfBirth instanceof Date ? customerData.dateOfBirth.toISOString().split("T")[0] : customerData.dateOfBirth)
      : null;
    const { error: reservationError } = await supabase.from("reservations").insert({
      id: reservationId,
      reservation_number: reservationNumber,
      vehicle_id: vehicleId!,
      client_id: clientId,
      start_date: pickupDate.toISOString(),
      end_date: returnDate.toISOString(),
      daily_rate: dailyRate,
      total_amount: totalAmount,
      subtotal_before_discount: subtotalAmount,
      coupon_id: appliedCoupon?.valid ? appliedCoupon.coupon_id : null,
      coupon_code: appliedCoupon?.valid ? appliedCoupon.coupon_code : null,
      coupon_discount_amount: couponDiscountAmount > 0 ? couponDiscountAmount : null,
      deposit_amount: globalDepositAmount,
      pickup_location_id: locationId || null,
      return_location_id: effectiveReturnLocationId || null,
      status: "pending",
      notes: customerData.notes || null,
      communication_preference: customerData.communicationPreference || "email",
      pickup_location_details: pickupLocationDetails || null,
      has_separate_biller: hasSeparateBiller,
      biller_name: hasSeparateBiller ? billerName || null : null,
      biller_email: hasSeparateBiller ? billerEmail || null : null,
      biller_address: hasSeparateBiller ? billerAddress || null : null,
      date_of_birth: dobValue,
      local_address: localAddress || null,
      ...(tenantId ? { tenant_id: tenantId } : {}),
    });

    if (reservationError) throw reservationError;

    if (selectedExtras.length > 0 && extras) {
      const extrasToInsert = selectedExtras.map((extraId) => {
        const extra = extras.find((e) => e.id === extraId)!;
        const price = extra.flat_fee && extra.flat_fee > 0 ? extra.flat_fee : extra.daily_rate * days;
        return {
          reservation_id: reservationId,
          rental_extra_id: extraId,
          quantity: 1,
          unit_price: extra.daily_rate,
          total_price: price,
        };
      });

      const { error: extrasError } = await supabase.from("reservation_extras").insert(extrasToInsert);
      if (extrasError) throw extrasError;
    }

    const contractId = createId();
    const contractNumber = generateContractNumber();
    const { error: contractError } = await supabase.from("contracts").insert({
      id: contractId,
      contract_number: contractNumber,
      reservation_id: reservationId,
      terms_accepted: true,
      signed_at: new Date().toISOString(),
      ...(tenantId ? { tenant_id: tenantId } : {}),
    });

    if (contractError) throw contractError;

    const invoiceId = createId();
    const invoiceNumber = generateInvoiceNumber();
    const { error: invoiceError } = await supabase.from("invoices").insert({
      id: invoiceId,
      invoice_number: invoiceNumber,
      reservation_id: reservationId,
      client_id: clientId,
      invoice_type: "rental",
      subtotal: Math.round(taxResult.subtotal * 100) / 100,
      tax_amount: taxAmount,
      discount_amount: couponDiscountAmount > 0 ? couponDiscountAmount : null,
      total_amount: totalAmount,
      payment_status: "pending",
      notes: appliedCoupon?.valid ? `Coupon ${appliedCoupon.coupon_code}: ${appliedCoupon.discount_label}` : null,
      ...(tenantId ? { tenant_id: tenantId } : {}),
    });

    if (invoiceError) throw invoiceError;

    // Increment coupon usage atomically via edge function
    if (appliedCoupon?.valid && appliedCoupon.coupon_id) {
      try {
        await supabase.functions.invoke("validate-coupon", {
          body: {
            action: "increment",
            coupon_id: appliedCoupon.coupon_id,
          },
        });
      } catch (err) {
        console.warn("Failed to increment coupon usage:", err);
      }
    }

    return { reservationId, contractId, invoiceId, totalAmount };
  };

  const sendConfirmationEmail = async (reservationId: string, contractId: string) => {
    if (!customerData) return;
    try {
      const { error: emailError } = await supabase.functions.invoke("send-reservation-email", {
        body: {
          reservationId,
          contractId,
          recipientEmail: customerData.email,
          billerEmail: hasSeparateBiller ? billerEmail : undefined,
          displayCurrency: displayCtx?.displayCurrency || undefined,
        },
      });

      if (emailError) {
        console.error("Failed to send confirmation email:", emailError);
      }
    } catch (emailError) {
      console.error("Failed to send confirmation email:", emailError);
    }
  };

  const handleConfirmBooking = async () => {
    if (!validateBooking()) return;

    setIsSubmitting(true);

    try {
      const result = await createBookingRecords();
      if (!result) return;

      await sendConfirmationEmail(result.reservationId, result.contractId);

      // If downpayment is not enabled, confirm immediately
      if (!downpaymentEnabled) {
        // The reservation was created as pending; for non-downpayment flows
        // the status should be confirmed. The webhook or admin will handle this.
      }

      // If this booking came from a quote acceptance, update the quote
      if (quoteToken) {
        try {
          await supabase
            .from("quotes")
            .update({
              status: "accepted",
              accepted_at: new Date().toISOString(),
              converted_reservation_id: result.reservationId,
            })
            .eq("acceptance_token", quoteToken);

          // Notify tenant about acceptance
          const { data: quoteData } = await supabase
            .from("quotes")
            .select("id")
            .eq("acceptance_token", quoteToken)
            .single();
          if (quoteData) {
            supabase.functions.invoke("send-quote-email", {
              body: {
                action: "notify_accept",
                quoteId: quoteData.id,
                clientName: `${customerData.firstName} ${customerData.lastName}`,
              },
            }).catch(() => {});
          }
        } catch (err) {
          console.warn("Failed to update quote status:", err);
        }
      }

      navigate(`${basePath}/confirmation/${result.reservationId}`);
    } catch (error: any) {
      console.error("Booking error:", error);
      toast.error(error?.message || t("public.checkout.failedToCreate"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePayNow = async () => {
    if (!validateBooking()) return;

    setIsPayNowLoading(true);

    try {
      const result = await createBookingRecords();
      if (!result) return;

      // Send confirmation email in background
      sendConfirmationEmail(result.reservationId, result.contractId);

      // If this booking came from a quote acceptance, update the quote
      if (quoteToken) {
        try {
          await supabase
            .from("quotes")
            .update({
              status: "accepted",
              accepted_at: new Date().toISOString(),
              converted_reservation_id: result.reservationId,
            })
            .eq("acceptance_token", quoteToken);

          const { data: quoteData } = await supabase
            .from("quotes")
            .select("id")
            .eq("acceptance_token", quoteToken)
            .single();
          if (quoteData) {
            supabase.functions.invoke("send-quote-email", {
              body: {
                action: "notify_accept",
                quoteId: quoteData.id,
                clientName: customerData ? `${customerData.firstName} ${customerData.lastName}` : "Customer",
              },
            }).catch(() => {});
          }
        } catch (err) {
          console.warn("Failed to update quote status:", err);
        }
      }

      // Build success/cancel URLs
      const origin = window.location.origin;
      const successUrl = `${origin}${basePath}/confirmation/${result.reservationId}?payment=success`;
      const cancelUrl = `${origin}${basePath}/confirmation/${result.reservationId}`;

      // Call the public Stripe Connect checkout edge function
      const { data, error } = await supabase.functions.invoke("stripe-connect-checkout-public", {
        body: {
          tenantId,
          reservationId: result.reservationId,
          invoiceId: result.invoiceId,
          amount: result.totalAmount,
          customerEmail: customerData?.email,
          successUrl,
          cancelUrl,
        },
      });

      if (error) throw new Error(error.message || "Failed to create payment session");

      const responseData = typeof data === "string" ? JSON.parse(data) : data;

      if (responseData?.error) {
        throw new Error(responseData.error);
      }

      if (responseData?.url) {
        window.location.href = responseData.url;
      } else {
        throw new Error("No checkout URL returned");
      }
    } catch (error: any) {
      console.error("Pay Now error:", error);
      toast.error(error?.message || t("public.checkout.failedToCreate"));
      setIsPayNowLoading(false);
    }
  };

  // Validation checks
  if (!vehicleId || !pickupDate || !returnDate) {
    return (
      <PublicLayout>
        <div className="container py-16 text-center">
          <h1 className="text-2xl font-bold mb-4">{t("public.checkout.invalidBooking")}</h1>
          <p className="text-muted-foreground mb-8">
            {t("public.checkout.invalidBookingDesc")}
          </p>
          <Button 
            onClick={() => navigate(`${basePath}`)}
            style={{ 
              backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
              color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
            }}
          >
            {t("public.checkout.startNewSearch")}
          </Button>
        </div>
      </PublicLayout>
    );
  }

  if (vehicleLoading) {
    return (
      <PublicLayout>
        <div className="container py-8">
          <Skeleton className="h-20 w-full mb-8" />
          <div className="grid lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2">
              <Skeleton className="h-96" />
            </div>
            <Skeleton className="h-64" />
          </div>
        </div>
      </PublicLayout>
    );
  }

  if (!vehicle || isAvailable === false) {
    return (
      <PublicLayout>
        <div className="container py-16 text-center">
          <h1 className="text-2xl font-bold mb-4">{t("public.checkout.vehicleNotAvailable")}</h1>
          <p className="text-muted-foreground mb-8">
            {t("public.checkout.vehicleNotAvailableDesc")}
          </p>
          <Button 
            onClick={() => navigate(`${basePath}/vehicles`)}
            style={{ 
              backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
              color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
            }}
          >
            {t("public.checkout.browseOtherVehicles")}
          </Button>
        </div>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout>
      <div className="container py-8">
        {/* Progress Steps */}
        <div className="max-w-2xl mx-auto mb-8">
          <BookingSteps currentStep={currentStep} steps={CHECKOUT_STEPS} />
        </div>

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Main content */}
          <div className="lg:col-span-2">
            {/* Step 1: Extras */}
            {currentStep === 1 && (
              <Card>
                <CardHeader>
                  <CardTitle>{t("public.checkout.addOnsExtras")}</CardTitle>
                </CardHeader>
                <CardContent>
                  {extrasLoading ? (
                    <div className="space-y-4">
                      {[1, 2, 3].map((i) => (
                        <Skeleton key={i} className="h-20" />
                      ))}
                    </div>
                  ) : (
                    <ExtrasSelector
                      extras={extras || []}
                      selectedExtras={selectedExtras}
                      onExtraToggle={handleExtraToggle}
                      days={days}
                    />
                  )}

                  <div className="flex gap-4 pt-6 border-t mt-6">
                    <Button type="button" variant="outline" onClick={handleBack}>
                      <ArrowLeft className="h-4 w-4 mr-2" />
                      {t("common.back")}
                    </Button>
                    <Button 
                      onClick={handleContinue} 
                      className="flex-1 hover:opacity-90"
                      style={{ 
                        backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
                        color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
                      }}
                    >
                      {t("common.continue")}
                      <ArrowRight className="h-4 w-4 ml-2" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Step 2: Customer Details */}
            {currentStep === 2 && (
              <Card>
                <CardHeader>
                  <CardTitle>{t("public.checkout.yourDetails")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CustomerForm 
                    onSubmit={handleCustomerSubmit}
                    defaultValues={customerData || undefined}
                    minimumAge={minimumAge}
                    licenseRequired={licenseRequired}
                  >
                    {/* Local Address */}
                    <div className="space-y-2">
                      <Label className="text-sm">{t("booking.customerForm.localAddress", "Local Address")}</Label>
                      <Input
                        value={localAddress}
                        onChange={(e) => setLocalAddress(e.target.value)}
                        placeholder={t("booking.customerForm.localAddressPlaceholder", "Hotel name, resort, or local address")}
                      />
                    </div>

                    {/* Biller section inside the customer form */}
                    <div className="space-y-3 border rounded-lg p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-muted-foreground" />
                          <Label htmlFor="separate-biller-switch" className="font-medium text-sm">{t("booking.customerForm.biller", "Biller")}</Label>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-muted-foreground">
                            {hasSeparateBiller ? t("booking.customerForm.separateBiller", "Separate biller") : t("booking.customerForm.sameAsDriver", "Same as driver")}
                          </span>
                          <Switch
                            id="separate-biller-switch"
                            checked={hasSeparateBiller}
                            onCheckedChange={setHasSeparateBiller}
                          />
                        </div>
                      </div>
                      {hasSeparateBiller && (
                        <div className="space-y-3">
                          <div>
                            <Label className="text-sm">{t("booking.customerForm.billerName", "Biller / Company Name")} *</Label>
                            <Input
                              value={billerName}
                              onChange={(e) => setBillerName(e.target.value)}
                              placeholder={t("booking.customerForm.billerNamePlaceholder", "Company name")}
                            />
                          </div>
                          <div>
                            <Label className="text-sm">{t("booking.customerForm.billerEmail", "Biller Email")} *</Label>
                            <Input
                              type="email"
                              value={billerEmail}
                              onChange={(e) => setBillerEmail(e.target.value)}
                              placeholder="billing@company.com"
                            />
                          </div>
                          <div>
                            <Label className="text-sm">{t("booking.customerForm.billerAddress", "Biller Address")}</Label>
                            <Input
                              value={billerAddress}
                              onChange={(e) => setBillerAddress(e.target.value)}
                              placeholder={t("booking.customerForm.billerAddressPlaceholder", "Company address")}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex gap-4 pt-6">
                      <Button type="button" variant="outline" onClick={handleBack}>
                        <ArrowLeft className="h-4 w-4 mr-2" />
                        {t("common.back")}
                      </Button>
                      <Button 
                        type="submit" 
                        className="flex-1 hover:opacity-90"
                        style={{ 
                          backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
                          color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
                        }}
                      >
                        {t("common.continue")}
                        <ArrowRight className="h-4 w-4 ml-2" />
                      </Button>
                    </div>
                  </CustomerForm>
                </CardContent>
              </Card>
            )}

            {/* Step 3: Review & Confirm */}
            {currentStep === 3 && (
              <div className="space-y-6">
                {/* Booking Summary */}
                <Card>
                  <CardHeader>
                    <CardTitle>{t("public.checkout.bookingSummary")}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {/* Vehicle */}
                    <div className="flex gap-4">
                      <div className="h-20 w-32 bg-muted rounded flex items-center justify-center shrink-0">
                        {vehicle.car_model?.image_url ? (
                          <img
                            src={vehicle.car_model.image_url}
                            alt={`${vehicle.car_model.brand} ${vehicle.car_model.model}`}
                            className="h-full w-full object-cover rounded"
                          />
                        ) : (
                          <Car className="h-8 w-8 text-muted-foreground" />
                        )}
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold">
                          {vehicle.car_model?.brand} {vehicle.car_model?.model}
                        </h3>
                        <p className="text-sm text-muted-foreground">
                          {vehicle.car_model?.year}
                        </p>
                      </div>
                    </div>

                    {/* Dates & Times */}
                    <div className="flex items-center gap-2 text-sm">
                      <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                      <span>
                        {formatReservationDateTime(pickupDate, "PP")} at {pickupTime} — {formatReservationDateTime(returnDate, "PP")} at {returnTime}
                      </span>
                      <span className="text-muted-foreground">({days} {t("common.days")})</span>
                    </div>

                    {/* Locations */}
                    {(selectedLocation || selectedReturnLocation) && (
                      <div className="space-y-2">
                        {selectedLocation && (
                          <div>
                          <div className="flex items-center gap-2 text-sm">
                              <MapPin className="h-4 w-4 text-muted-foreground" />
                              <span className="font-medium">{t("public.confirmation.pickupLocation", "Pickup")}:</span>
                              <span>{selectedLocation.name}</span>
                            </div>
                            {isSelfPickup && selfPickupAddresses.length > 0 && (
                              <div className="ml-6 mt-1 text-sm text-muted-foreground">
                                {selfPickupAddresses.length === 1 ? (
                                  <span>{selfPickupAddresses[0].label ? `${selfPickupAddresses[0].label} — ${selfPickupAddresses[0].address}` : selfPickupAddresses[0].address}</span>
                                ) : (
                                  pickupLocationDetails ? (
                                    <span>{pickupLocationDetails}</span>
                                  ) : (
                                    <span className="text-destructive text-xs">{t("booking.selfPickup.selectAddress", "Select pickup address")}</span>
                                  )
                                )}
                              </div>
                            )}
                            {selectedLocation.requires_customer_address && !isSelfPickup && (
                              <div className="ml-6 space-y-1 mt-1">
                                <Label className="text-xs font-medium">
                                  {t("public.checkout.locationDetails", "Address / Hotel Name")}
                                  <span className="text-destructive ml-1">*</span>
                                </Label>
                                <Input
                                  value={pickupLocationDetails}
                                  onChange={(e) => setPickupLocationDetails(e.target.value)}
                                  placeholder={t("public.checkout.locationDetailsPlaceholder", "Enter your hotel name or address")}
                                  className={`text-sm ${locationAddressMissing ? "border-destructive" : ""}`}
                                />
                                {locationAddressMissing && (
                                  <p className="text-xs text-destructive">
                                    {t("public.checkout.locationDetailsRequired", "This field is required for the selected pickup location.")}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                        {selectedReturnLocation && (
                          <div className="flex items-center gap-2 text-sm">
                            <MapPin className="h-4 w-4 text-muted-foreground" />
                            <span className="font-medium">{t("public.confirmation.returnLocation", "Return")}:</span>
                            <span>{selectedReturnLocation.name}</span>
                            {sameAsPickup && <span className="text-xs text-muted-foreground">({t("booking.searchForm.sameAsPickup", "Same as pickup")})</span>}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Customer Info */}
                    {customerData && (
                      <div className="pt-4 border-t">
                        <h4 className="font-medium mb-2">{t("public.checkout.yourInformation")}</h4>
                        <div className="text-sm text-muted-foreground space-y-1">
                          <p>{customerData.firstName} {customerData.lastName}</p>
                          <p>{customerData.email}</p>
                          <p>{customerData.phone}</p>
                          {customerData.address && <p>{customerData.address}</p>}
                        </div>
                      </div>
                    )}

                    {/* Extras */}
                    {extrasWithPrices.length > 0 && (
                      <div className="pt-4 border-t">
                        <h4 className="font-medium mb-2">{t("public.checkout.selectedAddOns")}</h4>
                        <ul className="text-sm text-muted-foreground space-y-1">
                          {extrasWithPrices.map((extra, idx) => (
                            <li key={idx} className="flex justify-between">
                              <span>{extra.name}</span>
                              <span>€{extra.price.toFixed(2)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Coupon Input */}
                <Card>
                  <CardContent className="pt-6">
                    <CouponInput
                      subtotal={(() => {
                        const dr = vehicle.car_model?.daily_rate || 0;
                        return dr * days + extrasWithPrices.reduce((s, e) => s + e.price, 0) + (selectedLocation?.pickup_fee || 0);
                      })()}
                      rentalDays={days}
                      dailyRate={vehicle.car_model?.daily_rate || 0}
                      rentalStartDate={pickupDate ? pickupDate.toISOString().split("T")[0] : undefined}
                      rentalEndDate={returnDate ? returnDate.toISOString().split("T")[0] : undefined}
                      appliedCoupon={appliedCoupon}
                      onApply={setAppliedCoupon}
                      onRemove={() => setAppliedCoupon(null)}
                      useEdgeFunction
                      collapsible
                    />
                  </CardContent>
                </Card>

                {/* Terms */}
                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-start gap-3">
                      <Checkbox
                        id="terms"
                        checked={termsAccepted}
                        onCheckedChange={(checked) => setTermsAccepted(checked as boolean)}
                      />
                      <Label htmlFor="terms" className="text-sm leading-relaxed">
                        {t("public.checkout.termsAgree")}{" "}
                        <Link to="/terms" className="text-primary underline">
                          {t("public.checkout.termsAndConditions")}
                        </Link>{" "}
                        {t("public.checkout.termsConfirm")}
                      </Label>
                    </div>
                  </CardContent>
                </Card>

                {/* Actions */}
                <div className="flex flex-col sm:flex-row gap-4">
                  <Button type="button" variant="outline" onClick={handleBack}>
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    {t("common.back")}
                  </Button>
                  <Button
                    onClick={handleConfirmBooking}
                    disabled={!termsAccepted || isSubmitting || isPayNowLoading || locationAddressMissing}
                    className="flex-1 hover:opacity-90"
                    variant="outline"
                  >
                    {isSubmitting ? t("common.processing") : t("public.checkout.confirmBookingBtn")}
                  </Button>
                  {stripePaymentEnabled && (
                    <Button
                      onClick={handlePayNow}
                      disabled={!termsAccepted || isSubmitting || isPayNowLoading || locationAddressMissing}
                      className="flex-1 hover:opacity-90"
                      style={{ 
                        backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
                        color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
                      }}
                    >
                      <CreditCard className="h-4 w-4 mr-2" />
                      {isPayNowLoading ? t("common.processing") : t("public.checkout.payNow", "Pay Now")}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Sidebar - Price Summary */}
          <div className="lg:col-span-1">
            <div className="sticky top-24">
              <PriceSummary
                dailyRate={vehicle.car_model?.daily_rate || 0}
                weeklyDiscountPct={vehicle.car_model?.weekly_discount_percentage}
                monthlyDiscountPct={vehicle.car_model?.monthly_discount_percentage}
                days={days}
                extras={extrasWithPrices}
                pickupFee={selectedLocation?.pickup_fee || 0}
                deposit={globalDepositAmount}
                couponDiscount={appliedCoupon?.valid ? (appliedCoupon.discount_amount || 0) : 0}
                couponLabel={appliedCoupon?.valid ? appliedCoupon.discount_label : undefined}
                freeDaysApplied={appliedCoupon?.valid ? appliedCoupon.free_days_applied : undefined}
              />
            </div>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
