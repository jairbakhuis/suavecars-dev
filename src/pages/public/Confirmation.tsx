import { useParams, Link } from "react-router-dom";
import { useTenant } from "@/contexts/TenantContext";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useCurrency } from "@/hooks/use-currency";
import { useSettings } from "@/hooks/use-settings";
import { generateWhatsAppLink } from "@/lib/whatsapp-utils";
import { CheckCircle, Calendar, MapPin, Car, Mail, Phone, Printer, MessageCircle } from "lucide-react";

export default function Confirmation() {
  const { id } = useParams<{ id: string }>();
  const { tenantSlug } = useTenant();
  const basePath = tenantSlug ? `/t/${tenantSlug}` : "";
  const { format: formatCurrency } = useCurrency();
  const { getSetting } = useSettings();
  const whatsappNumber = getSetting("whatsapp_number");
  const businessPhone = getSetting("business_phone");

  const { data: reservation, isLoading } = useQuery({
    queryKey: ["reservation-confirmation", id],
    queryFn: async () => {
      if (!id) return null;

      const { data, error } = await supabase
        .from("reservations")
        .select(`
          *,
          clients(*),
          vehicles!reservations_vehicle_id_fkey(
            id,
            license_plate,
            car_models(
              brand,
              model,
              category,
              image_url
            )
          ),
          pickup_locations!reservations_pickup_location_id_fkey(*),
          reservation_extras(
            *,
            rental_extras(name)
          )
        `)
        .eq("id", id)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <PublicLayout>
        <div className="container py-16">
          <div className="max-w-2xl mx-auto">
            <Skeleton className="h-20 w-full mb-8" />
            <Skeleton className="h-64 w-full" />
          </div>
        </div>
      </PublicLayout>
    );
  }

  if (!reservation) {
    return (
      <PublicLayout>
        <div className="container py-16 text-center">
          <h1 className="text-2xl font-bold mb-4">Reservation Not Found</h1>
          <p className="text-muted-foreground mb-8">
            We couldn't find this reservation. Please check your confirmation email.
          </p>
          <Button asChild>
            <Link to="/demo">Return to Home</Link>
          </Button>
        </div>
      </PublicLayout>
    );
  }

  const vehicle = reservation.vehicles as any;
  const client = reservation.clients as any;
  const location = reservation.pickup_locations as any;
  const extras = reservation.reservation_extras as any[];

  return (
    <PublicLayout>
      <div className="container py-12">
        <div className="max-w-2xl mx-auto">
          {/* Success header */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center h-16 w-16 rounded-full bg-primary/10 text-primary mb-4">
              <CheckCircle className="h-8 w-8" />
            </div>
            <h1 className="text-3xl font-bold mb-2">Booking Confirmed!</h1>
            <p className="text-muted-foreground">
              Your reservation has been successfully created.
            </p>
          </div>

          {/* Reservation number */}
          <Card className="mb-6">
            <CardContent className="p-6 text-center">
              <p className="text-sm text-muted-foreground mb-1">Reservation Number</p>
              <p className="text-2xl font-mono font-bold tracking-wider">
                {reservation.reservation_number}
              </p>
            </CardContent>
          </Card>

          {/* Booking details */}
          <Card className="mb-6">
            <CardContent className="p-6 space-y-6">
              {/* Vehicle */}
              <div className="flex gap-4">
                <div className="h-20 w-32 bg-muted rounded flex items-center justify-center shrink-0 overflow-hidden">
                  {vehicle?.car_models?.image_url ? (
                    <img
                      src={vehicle.car_models.image_url}
                      alt={`${vehicle.car_models.brand} ${vehicle.car_models.model}`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Car className="h-8 w-8 text-muted-foreground" />
                  )}
                </div>
                <div>
                  <h3 className="font-semibold">
                    {vehicle?.car_models?.brand} {vehicle?.car_models?.model}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {vehicle?.car_models?.category}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    License: {vehicle?.license_plate}
                  </p>
                </div>
              </div>

              {/* Dates */}
              <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                <div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                    <Calendar className="h-4 w-4" />
                    Pickup
                  </div>
                  <p className="font-medium">
                    {format(new Date(reservation.start_date), "EEEE, MMMM d, yyyy")}
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                    <Calendar className="h-4 w-4" />
                    Return
                  </div>
                  <p className="font-medium">
                    {format(new Date(reservation.end_date), "EEEE, MMMM d, yyyy")}
                  </p>
                </div>
              </div>

              {/* Location */}
              {location && (
                <div className="pt-4 border-t">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                    <MapPin className="h-4 w-4" />
                    Pickup Location
                  </div>
                  <p className="font-medium">{location.name}</p>
                  <p className="text-sm text-muted-foreground">{location.address}</p>
                </div>
              )}

              {/* Extras */}
              {extras && extras.length > 0 && (
                <div className="pt-4 border-t">
                  <p className="text-sm text-muted-foreground mb-2">Extras</p>
                  <ul className="space-y-1">
                    {extras.map((extra: any) => (
                      <li key={extra.id} className="flex justify-between text-sm">
                        <span>{extra.rental_extras?.name}</span>
                        <span>{formatCurrency(extra.total_price)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Total */}
              <div className="pt-4 border-t flex justify-between items-center">
                <span className="font-semibold">Total Amount</span>
                <span className="text-xl font-bold">{formatCurrency(reservation.total_amount)}</span>
              </div>

              {/* Deposit note */}
              {reservation.deposit_amount && reservation.deposit_amount > 0 && (
                <p className="text-xs text-muted-foreground">
                  A refundable security deposit of {formatCurrency(reservation.deposit_amount)} will be collected at pickup.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Customer details */}
          <Card className="mb-6">
            <CardContent className="p-6">
              <h3 className="font-semibold mb-4">Your Details</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-muted-foreground">Name</span>
                  <p>{client?.first_name} {client?.last_name}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">License</span>
                  <p>{client?.driver_license_number || "-"}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <span>{client?.email}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  <span>{client?.phone}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Next steps */}
          <Card className="mb-8">
            <CardContent className="p-6">
              <h3 className="font-semibold mb-4">What's Next?</h3>
              <ul className="space-y-3 text-sm">
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-medium">1</span>
                  <span>A confirmation email has been sent to {client?.email}</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-medium">2</span>
                  <span>Bring your driver's license and ID to the pickup location</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-medium">3</span>
                  <span>Have a valid credit/debit card ready for the security deposit</span>
                </li>
              </ul>
            </CardContent>
          </Card>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="h-4 w-4 mr-2" />
              Print Confirmation
            </Button>
            <Button asChild>
              <Link to={`${basePath}/manage-reservation?ref=${reservation.reservation_number}&email=${encodeURIComponent(client?.email || "")}`}>
                Modify or Cancel
              </Link>
            </Button>
            <Button variant="ghost" asChild>
              <Link to="/">Return to Home</Link>
            </Button>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
