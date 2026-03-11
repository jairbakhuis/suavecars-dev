import { useParams, Link, useSearchParams } from "react-router-dom";
import { useTenant } from "@/contexts/TenantContext";
import { useBasePath } from "@/hooks/use-base-path";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useCurrency } from "@/hooks/use-currency";
import { useSettings } from "@/hooks/use-settings";
import { generateWhatsAppLink } from "@/lib/whatsapp-utils";
import { CheckCircle, Calendar, MapPin, Car, Mail, Phone, Printer, MessageCircle, CreditCard } from "lucide-react";
import { useTranslation } from "react-i18next";

export default function Confirmation() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const basePath = useBasePath();
  const { format: formatCurrency } = useCurrency();
  const { getSetting } = useSettings();
  const whatsappNumber = getSetting("whatsapp_number");
  const businessPhone = getSetting("business_phone");
  const paymentSuccess = searchParams.get("payment") === "success";

  const { data: reservation, isLoading } = useQuery({
    queryKey: ["reservation-confirmation", id],
    queryFn: async () => {
      if (!id) return null;
      const { data, error } = await supabase
        .from("reservations")
        .select(`*, clients(*), vehicles!reservations_vehicle_id_fkey(id, license_plate, car_models(brand, model, category, image_url)), pickup_locations:pickup_location_id(*), return_locations:return_location_id(*), reservation_extras(*, rental_extras(name))`)
        .eq("id", id)
        .maybeSingle();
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
          <h1 className="text-2xl font-bold mb-4">{t("public.confirmation.reservationNotFound")}</h1>
          <p className="text-muted-foreground mb-8">{t("public.confirmation.reservationNotFoundDesc")}</p>
          <Button asChild><Link to="/demo">{t("public.confirmation.returnToHome")}</Link></Button>
        </div>
      </PublicLayout>
    );
  }

  const vehicle = reservation.vehicles as any;
  const client = reservation.clients as any;
  const location = reservation.pickup_locations as any;
  const returnLoc = reservation.return_locations as any;
  const extras = reservation.reservation_extras as any[];

  return (
    <PublicLayout>
      <div className="container py-12">
        <div className="max-w-2xl mx-auto">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center h-16 w-16 rounded-full bg-primary/10 text-primary mb-4">
              <CheckCircle className="h-8 w-8" />
            </div>
            <h1 className="text-3xl font-bold mb-2">{t("public.confirmation.bookingConfirmed")}</h1>
            <p className="text-muted-foreground">{t("public.confirmation.reservationCreated")}</p>
            {paymentSuccess && (
              <Badge className="mt-3 bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 border-green-200 dark:border-green-800">
                <CreditCard className="h-3 w-3 mr-1" />
                {t("public.confirmation.paymentSuccessful", "Payment Successful")}
              </Badge>
            )}
          </div>

          <Card className="mb-6">
            <CardContent className="p-6 text-center">
              <p className="text-sm text-muted-foreground mb-1">{t("public.confirmation.reservationNumber")}</p>
              <p className="text-2xl font-mono font-bold tracking-wider">{reservation.reservation_number}</p>
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardContent className="p-6 space-y-6">
              <div className="flex gap-4">
                <div className="h-20 w-32 bg-muted rounded flex items-center justify-center shrink-0 overflow-hidden">
                  {vehicle?.car_models?.image_url ? (
                    <img src={vehicle.car_models.image_url} alt={`${vehicle.car_models.brand} ${vehicle.car_models.model}`} className="h-full w-full object-cover" />
                  ) : (
                    <Car className="h-8 w-8 text-muted-foreground" />
                  )}
                </div>
                <div>
                  <h3 className="font-semibold">{vehicle?.car_models?.brand} {vehicle?.car_models?.model}</h3>
                  <p className="text-sm text-muted-foreground">{vehicle?.car_models?.category}</p>
                  <p className="text-xs text-muted-foreground mt-1">{t("public.checkout.license")}: {vehicle?.license_plate}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                <div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1"><Calendar className="h-4 w-4" />{t("public.confirmation.pickup")}</div>
                  <p className="font-medium">{format(new Date(reservation.start_date), "EEEE, MMMM d, yyyy")}</p>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1"><Calendar className="h-4 w-4" />{t("public.confirmation.return")}</div>
                  <p className="font-medium">{format(new Date(reservation.end_date), "EEEE, MMMM d, yyyy")}</p>
                </div>
              </div>

              {location && (
                <div className="pt-4 border-t">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1"><MapPin className="h-4 w-4" />{t("public.confirmation.pickupLocation")}</div>
                  <p className="font-medium">{location.name}</p>
                  <p className="text-sm text-muted-foreground">{location.address}</p>
                </div>
              )}

              {returnLoc && (
                <div className="pt-2">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1"><MapPin className="h-4 w-4" />{t("public.confirmation.returnLocation", "Return Location")}</div>
                  <p className="font-medium">{returnLoc.name}</p>
                  <p className="text-sm text-muted-foreground">{returnLoc.address}</p>
                </div>
              )}

              {extras && extras.length > 0 && (
                <div className="pt-4 border-t">
                  <p className="text-sm text-muted-foreground mb-2">{t("public.confirmation.extras")}</p>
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

              <div className="pt-4 border-t flex justify-between items-center">
                <span className="font-semibold">{t("public.confirmation.totalAmount")}</span>
                <span className="text-xl font-bold">{formatCurrency(reservation.total_amount)}</span>
              </div>

              {reservation.deposit_amount && reservation.deposit_amount > 0 && (
                <p className="text-xs text-muted-foreground">
                  {t("public.confirmation.depositNote", { amount: formatCurrency(reservation.deposit_amount) })}
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardContent className="p-6">
              <h3 className="font-semibold mb-4">{t("public.confirmation.yourDetails")}</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-muted-foreground">{t("public.confirmation.name")}</span>
                  <p>{client?.first_name} {client?.last_name}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">{t("public.confirmation.license")}</span>
                  <p>{client?.driver_license_number || "-"}</p>
                </div>
                <div className="flex items-center gap-2"><Mail className="h-4 w-4 text-muted-foreground" /><span>{client?.email}</span></div>
                <div className="flex items-center gap-2"><Phone className="h-4 w-4 text-muted-foreground" /><span>{client?.phone}</span></div>
              </div>
            </CardContent>
          </Card>

          <Card className="mb-8">
            <CardContent className="p-6">
              <h3 className="font-semibold mb-4">{t("public.confirmation.whatsNext")}</h3>
              <ul className="space-y-3 text-sm">
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-medium">1</span>
                  <span>{t("public.confirmation.step1", { email: client?.email })}</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-medium">2</span>
                  <span>{t("public.confirmation.step2")}</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-medium">3</span>
                  <span>{t("public.confirmation.step3")}</span>
                </li>
              </ul>
            </CardContent>
          </Card>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="h-4 w-4 mr-2" />{t("public.confirmation.printConfirmation")}
            </Button>
            <Button asChild>
              <Link to={`${basePath}/manage-reservation?ref=${reservation.reservation_number}&email=${encodeURIComponent(client?.email || "")}`}>
                {t("public.confirmation.modifyOrCancel")}
              </Link>
            </Button>
            <Button variant="ghost" asChild>
              <Link to="/">{t("public.confirmation.returnToHome")}</Link>
            </Button>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}