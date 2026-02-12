import { useState, useMemo } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useTenant } from "@/contexts/TenantContext";
import { differenceInDays, format } from "date-fns";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { BookingSteps } from "@/components/booking/BookingSteps";
import { CustomerForm, CustomerFormData } from "@/components/booking/CustomerForm";
import { ExtrasSelector } from "@/components/booking/ExtrasSelector";
import { PriceSummary } from "@/components/booking/PriceSummary";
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
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Car, CalendarIcon, MapPin } from "lucide-react";
import { Link } from "react-router-dom";

const CHECKOUT_STEPS = [
  { title: "Add-Ons", description: "Optional extras" },
  { title: "Your Details", description: "Contact information" },
  { title: "Review", description: "Confirm booking" },
];

export default function Checkout() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { tenantSlug, tenantId } = useTenant();
  const basePath = tenantSlug ? `/t/${tenantSlug}` : "";

  const vehicleId = searchParams.get("vehicleId");
  const pickupDate = searchParams.get("pickup") ? new Date(searchParams.get("pickup")!) : undefined;
  const returnDate = searchParams.get("return") ? new Date(searchParams.get("return")!) : undefined;
  const locationId = searchParams.get("location") || undefined;
  const pickupTime = searchParams.get("pickupTime") || "09:00";
  const returnTime = searchParams.get("returnTime") || "09:00";

  const [currentStep, setCurrentStep] = useState(1);
  const [customerData, setCustomerData] = useState<CustomerFormData | null>(null);
  const [selectedExtras, setSelectedExtras] = useState<string[]>([]);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: vehicle, isLoading: vehicleLoading } = usePublicVehicle(vehicleId || undefined);
  const { data: extras, isLoading: extrasLoading } = usePublicExtras();
  const { data: locations } = usePublicLocations();
  const { data: isAvailable } = useVehicleAvailability(vehicleId || undefined, pickupDate, returnDate);
  const { data: settings = [] } = useBusinessSettings();

  const depositEnabled = settings.find((s) => s.key === "deposit_enabled")?.value === "true";
  const globalDepositAmount = depositEnabled
    ? parseFloat(settings.find((s) => s.key === "deposit_amount")?.value || "0")
    : 0;

  const days = pickupDate && returnDate ? differenceInDays(returnDate, pickupDate) || 1 : 1;
  const selectedLocation = locations?.find((l) => l.id === locationId);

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

  const handleConfirmBooking = async () => {
    if (!customerData || !vehicle || !pickupDate || !returnDate) return;

    setIsSubmitting(true);

    try {
      const createId = () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const cryptoObj: any = (globalThis as any).crypto;

        if (cryptoObj?.randomUUID) {
          return cryptoObj.randomUUID() as string;
        }

        if (cryptoObj?.getRandomValues) {
          const bytes = new Uint8Array(16);
          cryptoObj.getRandomValues(bytes);
          // RFC 4122 v4
          bytes[6] = (bytes[6] & 0x0f) | 0x40;
          bytes[8] = (bytes[8] & 0x3f) | 0x80;
          const hex = Array.from(bytes)
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("");
          return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
        }

        // Reject unsupported browsers - Math.random() is not cryptographically secure
        throw new Error('Your browser does not support secure random number generation. Please use a modern browser.');
      };

      // 1. Create client (public checkout must NOT require reading client data)
      const {
        data: { session },
      } = await supabase.auth.getSession();

      let clientId: string | null = null;

      // If an admin/staff user is signed in, try to reuse an existing client.
      if (session?.user) {
        const { data: clients, error: findClientError } = await supabase
          .from("clients")
          .select("id")
          .eq("email", customerData.email)
          .limit(1);

        if (findClientError) {
          console.warn("Client lookup failed (will create new client):", findClientError);
        } else {
          clientId = clients?.[0]?.id ?? null;
        }
      }

      if (!clientId) {
        // Important: we generate the UUID client-side so we don't need to SELECT the inserted row.
        clientId = createId();

        const { error: clientError } = await supabase.from("clients").insert({
          id: clientId,
          first_name: customerData.firstName,
          last_name: customerData.lastName,
          email: customerData.email,
          phone: customerData.phone,
          address: customerData.address || null,
          city: customerData.city || null,
          notes: customerData.notes || null,
          communication_preference: customerData.communicationPreference || "email",
          ...(tenantId ? { tenant_id: tenantId } : {}),
        });

        if (clientError) throw clientError;
      }

      // 2. Calculate total amount
      const dailyRate = vehicle.car_model!.daily_rate;
      const rentalTotal = dailyRate * days;
      const extrasTotal = extrasWithPrices.reduce((sum, e) => sum + e.price, 0);
      const pickupFee = selectedLocation?.pickup_fee || 0;
      const totalAmount = rentalTotal + extrasTotal + pickupFee;

      // 3. Create reservation
      const reservationId = createId();
      const reservationNumber = generateReservationNumber();
      const { error: reservationError } = await supabase.from("reservations").insert({
        id: reservationId,
        reservation_number: reservationNumber,
        vehicle_id: vehicleId!,
        client_id: clientId,
        start_date: pickupDate.toISOString(),
        end_date: returnDate.toISOString(),
        daily_rate: dailyRate,
        total_amount: totalAmount,
        deposit_amount: globalDepositAmount,
        pickup_location_id: locationId || null,
        status: "confirmed",
        notes: customerData.notes || null,
        communication_preference: customerData.communicationPreference || "email",
        ...(tenantId ? { tenant_id: tenantId } : {}),
      });

      if (reservationError) throw reservationError;

      // 4. Create reservation extras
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

      // 5. Create contract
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

      // 6. Create invoice
      const invoiceId = createId();
      const invoiceNumber = generateInvoiceNumber();
      const { error: invoiceError } = await supabase.from("invoices").insert({
        id: invoiceId,
        invoice_number: invoiceNumber,
        reservation_id: reservationId,
        client_id: clientId,
        invoice_type: "rental",
        subtotal: totalAmount,
        total_amount: totalAmount,
        payment_status: "pending",
        ...(tenantId ? { tenant_id: tenantId } : {}),
      });

      if (invoiceError) throw invoiceError;

      // 7. Send confirmation email
      try {
        const { error: emailError } = await supabase.functions.invoke("send-reservation-email", {
          body: {
            reservationId: reservationId,
            contractId: contractId,
            recipientEmail: customerData.email,
          },
        });

        if (emailError) {
          console.error("Failed to send confirmation email:", emailError);
        }
      } catch (emailError) {
        // Don't fail the booking if email fails, just log it
        console.error("Failed to send confirmation email:", emailError);
      }

      // 8. Navigate to confirmation
      navigate(`${basePath}/confirmation/${reservationId}`);
    } catch (error: any) {
      console.error("Booking error:", error);
      toast.error(error?.message || "Failed to create booking. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Validation checks
  if (!vehicleId || !pickupDate || !returnDate) {
    return (
      <PublicLayout>
        <div className="container py-16 text-center">
          <h1 className="text-2xl font-bold mb-4">Invalid Booking</h1>
          <p className="text-muted-foreground mb-8">
            Missing required booking information. Please start your search again.
          </p>
          <Button 
            onClick={() => navigate(`${basePath}`)}
            style={{ 
              backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
              color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
            }}
          >
            Start New Search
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
          <h1 className="text-2xl font-bold mb-4">Vehicle Not Available</h1>
          <p className="text-muted-foreground mb-8">
            This vehicle is no longer available for your selected dates.
          </p>
          <Button 
            onClick={() => navigate(`${basePath}/vehicles`)}
            style={{ 
              backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
              color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
            }}
          >
            Browse Other Vehicles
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
                  <CardTitle>Add-Ons & Extras</CardTitle>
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
                      Back
                    </Button>
                    <Button 
                      onClick={handleContinue} 
                      className="flex-1 hover:opacity-90"
                      style={{ 
                        backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
                        color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
                      }}
                    >
                      Continue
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
                  <CardTitle>Your Details</CardTitle>
                </CardHeader>
                <CardContent>
                  <CustomerForm 
                    onSubmit={handleCustomerSubmit}
                    defaultValues={customerData || undefined}
                  >
                    <div className="flex gap-4 pt-6">
                      <Button type="button" variant="outline" onClick={handleBack}>
                        <ArrowLeft className="h-4 w-4 mr-2" />
                        Back
                      </Button>
                      <Button 
                        type="submit" 
                        className="flex-1 hover:opacity-90"
                        style={{ 
                          backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
                          color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
                        }}
                      >
                        Continue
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
                    <CardTitle>Booking Summary</CardTitle>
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
                        <p className="text-sm text-muted-foreground">
                          License: {vehicle.license_plate}
                        </p>
                      </div>
                    </div>

                    {/* Dates & Times */}
                    <div className="flex items-center gap-2 text-sm">
                      <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                      <span>
                        {format(pickupDate, "PP")} at {pickupTime} — {format(returnDate, "PP")} at {returnTime}
                      </span>
                      <span className="text-muted-foreground">({days} days)</span>
                    </div>

                    {/* Location */}
                    {selectedLocation && (
                      <div className="flex items-center gap-2 text-sm">
                        <MapPin className="h-4 w-4 text-muted-foreground" />
                        <span>{selectedLocation.name}</span>
                      </div>
                    )}

                    {/* Customer Info */}
                    {customerData && (
                      <div className="pt-4 border-t">
                        <h4 className="font-medium mb-2">Your Information</h4>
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
                        <h4 className="font-medium mb-2">Selected Add-Ons</h4>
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
                        I agree to the{" "}
                        <Link to="/terms" className="text-primary underline">
                          Terms and Conditions
                        </Link>{" "}
                        and confirm that all information provided is accurate.
                      </Label>
                    </div>
                  </CardContent>
                </Card>

                {/* Actions */}
                <div className="flex gap-4">
                  <Button type="button" variant="outline" onClick={handleBack}>
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Back
                  </Button>
                  <Button
                    onClick={handleConfirmBooking}
                    disabled={!termsAccepted || isSubmitting}
                    className="flex-1 hover:opacity-90"
                    style={{ 
                      backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
                      color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
                    }}
                  >
                    {isSubmitting ? "Processing..." : "Confirm Booking"}
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Sidebar - Price Summary */}
          <div className="lg:col-span-1">
            <div className="sticky top-24">
              <PriceSummary
                dailyRate={vehicle.car_model?.daily_rate || 0}
                days={days}
                extras={extrasWithPrices}
                pickupFee={selectedLocation?.pickup_fee || 0}
                deposit={globalDepositAmount}
              />
            </div>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
