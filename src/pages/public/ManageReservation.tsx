import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { format, differenceInCalendarDays } from "date-fns";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { useCurrency } from "@/hooks/use-currency";
import { toast } from "sonner";
import {
  Search, Calendar as CalendarIcon, Car, MapPin, AlertTriangle, CheckCircle, XCircle, Loader2, Edit3,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

export default function ManageReservation() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const { format: formatCurrency } = useCurrency();

  const [reservationNumber, setReservationNumber] = useState(searchParams.get("ref") || "");
  const [email, setEmail] = useState(searchParams.get("email") || "");
  const [loading, setLoading] = useState(false);
  const [reservation, setReservation] = useState<any>(null);
  const [canModify, setCanModify] = useState(false);
  const [cutoffHours, setCutoffHours] = useState(24);
  const [error, setError] = useState("");

  // Edit mode
  const [editing, setEditing] = useState(false);
  const [newStartDate, setNewStartDate] = useState<Date | undefined>();
  const [newEndDate, setNewEndDate] = useState<Date | undefined>();
  const [saving, setSaving] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  // Auto-lookup if query params present
  useEffect(() => {
    if (searchParams.get("ref") && searchParams.get("email")) {
      handleLookup();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const callEdgeFunction = async (payload: any) => {
    const { data, error } = await supabase.functions.invoke("manage-reservation", {
      body: payload,
    });
    if (error) {
      // The edge function returns JSON error bodies even on non-2xx status codes
      // Try to parse the actual error message from the response
      if (data && data.error) {
        return data; // Return data so the caller can handle the error message
      }
      throw new Error(error.message || "Something went wrong");
    }
    return data;
  };

  const handleLookup = async () => {
    if (!reservationNumber.trim() || !email.trim()) {
      setError(t("public.manage.enterBoth"));
      return;
    }

    setLoading(true);
    setError("");
    setReservation(null);
    setSuccess(null);

    try {
      const data = await callEdgeFunction({
        reservation_number: reservationNumber.trim(),
        email: email.trim(),
        action: "lookup",
      });

      if (data.error) {
        setError(data.error);
      } else {
        setReservation(data.reservation);
        setCanModify(data.canModify);
        setCutoffHours(data.cutoffHours);
        setNewStartDate(new Date(data.reservation.start_date));
        setNewEndDate(new Date(data.reservation.end_date));
      }
    } catch (err: any) {
      setError(err.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const handleModifyDates = async () => {
    if (!newStartDate || !newEndDate) return;

    setSaving(true);
    setError("");

    try {
      const data = await callEdgeFunction({
        reservation_number: reservationNumber.trim(),
        email: email.trim(),
        action: "modify_dates",
        new_start_date: format(newStartDate, "yyyy-MM-dd"),
        new_end_date: format(newEndDate, "yyyy-MM-dd"),
      });

      if (data.error) {
        setError(data.error);
      } else {
        setSuccess(t("public.manage.updatedSuccess"));
        setEditing(false);
        handleLookup();
      }
    } catch (err: any) {
      setError(err.message || "Failed to update reservation");
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async () => {
    setCancelling(true);
    setError("");

    try {
      const data = await callEdgeFunction({
        reservation_number: reservationNumber.trim(),
        email: email.trim(),
        action: "cancel",
      });

      if (data.error) {
        setError(data.error);
      } else {
        setSuccess(t("public.manage.cancelledSuccess"));
        setReservation(null);
      }
    } catch (err: any) {
      setError(err.message || "Failed to cancel reservation");
    } finally {
      setCancelling(false);
    }
  };

  const vehicle = reservation?.vehicles;
  const carModel = vehicle?.car_models;
  const client = reservation?.clients;
  const extras = reservation?.reservation_extras || [];
  const days = reservation
    ? Math.max(1, differenceInCalendarDays(new Date(reservation.end_date), new Date(reservation.start_date)))
    : 0;

  const newDays = newStartDate && newEndDate
    ? Math.max(1, differenceInCalendarDays(newEndDate, newStartDate))
    : 0;
  const estimatedNewTotal = newDays * (reservation?.daily_rate || 0);

  return (
    <PublicLayout>
      <div className="container py-12">
        <div className="max-w-2xl mx-auto">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold mb-2">{t("public.manage.title")}</h1>
            <p className="text-muted-foreground">
              {t("public.manage.subtitle")}
            </p>
          </div>

          {/* Lookup Form */}
          {!reservation && !success && (
            <Card>
              <CardContent className="p-6 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="res-number">{t("public.manage.reservationNumber")}</Label>
                  <Input
                    id="res-number"
                    placeholder={t("public.manage.reservationNumberPlaceholder")}
                    value={reservationNumber}
                    onChange={(e) => setReservationNumber(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="res-email">{t("public.manage.emailAddress")}</Label>
                  <Input
                    id="res-email"
                    type="email"
                    placeholder={t("public.manage.emailPlaceholder")}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                {error && (
                  <div className="flex items-center gap-2 text-destructive text-sm">
                    <AlertTriangle className="h-4 w-4" />
                    {error}
                  </div>
                )}

                <Button onClick={handleLookup} disabled={loading} className="w-full">
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <Search className="h-4 w-4 mr-2" />
                  )}
                  {t("public.manage.lookUp")}
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Success message */}
          {success && (
            <Card className="mb-6">
              <CardContent className="p-6 text-center">
                <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-4" />
                <p className="text-lg font-medium">{success}</p>
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => {
                    setSuccess(null);
                    setReservation(null);
                  }}
                >
                  {t("public.manage.lookUpAnother")}
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Reservation Details */}
          {reservation && !success && (
            <div className="space-y-6">
              {/* Status bar */}
              {!canModify && (
                <div className="flex items-center gap-3 p-4 rounded-lg bg-orange-50 border border-orange-200 text-orange-800 dark:bg-orange-950/30 dark:border-orange-800 dark:text-orange-300">
                  <AlertTriangle className="h-5 w-5 shrink-0" />
                  <p className="text-sm">
                    {t("public.manage.modificationNotAllowed", { hours: cutoffHours })}
                  </p>
                </div>
              )}

              {error && (
                <div className="flex items-center gap-2 text-destructive text-sm p-3 rounded-lg bg-destructive/10">
                  <AlertTriangle className="h-4 w-4" />
                  {error}
                </div>
              )}

              {/* Reservation number */}
              <Card>
                <CardContent className="p-6 text-center">
                  <p className="text-sm text-muted-foreground mb-1">{t("public.manage.reservation")}</p>
                  <p className="text-2xl font-mono font-bold tracking-wider">{reservation.reservation_number}</p>
                  <span className={cn(
                    "inline-block mt-2 px-3 py-1 rounded-full text-xs font-medium",
                    reservation.status === "confirmed" && "bg-green-100 text-green-800",
                    reservation.status === "pending" && "bg-yellow-100 text-yellow-800",
                    reservation.status === "cancelled" && "bg-red-100 text-red-800",
                  )}>
                    {String(t(`reservations.status.${reservation.status}`, reservation.status))}
                  </span>
                </CardContent>
              </Card>

              {/* Vehicle */}
              <Card>
                <CardContent className="p-6">
                  <div className="flex gap-4">
                    <div className="h-20 w-32 bg-muted rounded flex items-center justify-center shrink-0 overflow-hidden">
                      {carModel?.image_url ? (
                        <img src={carModel.image_url} alt={`${carModel.brand} ${carModel.model}`} className="h-full w-full object-cover" />
                      ) : (
                        <Car className="h-8 w-8 text-muted-foreground" />
                      )}
                    </div>
                    <div>
                      <h3 className="font-semibold">{carModel?.brand} {carModel?.model}</h3>
                      <p className="text-sm text-muted-foreground">{carModel?.category}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Dates — view or edit */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-lg">{t("public.manage.rentalPeriod")}</CardTitle>
                  {canModify && !editing && (
                    <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                      <Edit3 className="h-4 w-4 mr-1" /> {t("public.manage.changeDates")}
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="space-y-4">
                  {!editing ? (
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                          <CalendarIcon className="h-4 w-4" /> {t("public.manage.pickup")}
                        </div>
                        <p className="font-medium">{format(new Date(reservation.start_date), "EEE, MMM d, yyyy")}</p>
                      </div>
                      <div>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                          <CalendarIcon className="h-4 w-4" /> {t("public.manage.return")}
                        </div>
                        <p className="font-medium">{format(new Date(reservation.end_date), "EEE, MMM d, yyyy")}</p>
                      </div>
                      <div className="col-span-2 text-sm text-muted-foreground">
                        {days} {days !== 1 ? t("common.days") : t("common.day")} • {formatCurrency(reservation.daily_rate)}/{t("common.day")}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>{t("public.manage.newPickupDate")}</Label>
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button variant="outline" className="w-full justify-start text-left font-normal">
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {newStartDate ? format(newStartDate, "MMM d, yyyy") : t("common.select")}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0">
                              <Calendar
                                mode="single"
                                selected={newStartDate}
                                onSelect={setNewStartDate}
                                disabled={(date) => date < new Date()}
                              />
                            </PopoverContent>
                          </Popover>
                        </div>
                        <div className="space-y-2">
                          <Label>{t("public.manage.newReturnDate")}</Label>
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button variant="outline" className="w-full justify-start text-left font-normal">
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {newEndDate ? format(newEndDate, "MMM d, yyyy") : t("common.select")}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0">
                              <Calendar
                                mode="single"
                                selected={newEndDate}
                                onSelect={setNewEndDate}
                                disabled={(date) => (newStartDate ? date < newStartDate : false)}
                              />
                            </PopoverContent>
                          </Popover>
                        </div>
                      </div>

                      {newDays > 0 && (
                        <div className="p-3 rounded-lg bg-muted/50 text-sm">
                          <div className="flex justify-between">
                            <span>{newDays} {newDays !== 1 ? t("common.days") : t("common.day")} × {formatCurrency(reservation.daily_rate)}</span>
                            <span className="font-medium">≈ {formatCurrency(estimatedNewTotal)}</span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-1">{t("public.manage.finalTotalNote")}</p>
                        </div>
                      )}

                      <div className="flex gap-2">
                        <Button onClick={handleModifyDates} disabled={saving || !newStartDate || !newEndDate}>
                          {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                          {t("public.manage.saveChanges")}
                        </Button>
                        <Button variant="outline" onClick={() => setEditing(false)}>{t("common.cancel")}</Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Location */}
              {reservation.pickup_locations && (
                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                      <MapPin className="h-4 w-4" /> {t("public.manage.pickupLocation")}
                    </div>
                    <p className="font-medium">{reservation.pickup_locations.name}</p>
                    <p className="text-sm text-muted-foreground">{reservation.pickup_locations.address}</p>
                  </CardContent>
                </Card>
              )}

              {/* Total */}
              <Card>
                <CardContent className="p-6 flex justify-between items-center">
                  <span className="font-semibold">{t("public.manage.totalAmount")}</span>
                  <span className="text-xl font-bold">{formatCurrency(reservation.total_amount)}</span>
                </CardContent>
              </Card>

              {/* Cancel button */}
              {canModify && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive" className="w-full">
                      <XCircle className="h-4 w-4 mr-2" /> {t("public.manage.cancelReservation")}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>{t("public.manage.cancelConfirmTitle")}</AlertDialogTitle>
                      <AlertDialogDescription>
                        {t("public.manage.cancelConfirmDesc", { number: reservation.reservation_number })}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>{t("public.manage.keepReservation")}</AlertDialogCancel>
                      <AlertDialogAction onClick={handleCancel} disabled={cancelling}>
                        {cancelling ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                        {t("public.manage.yesCancel")}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}

              {/* Back button */}
              <Button
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setReservation(null);
                  setError("");
                }}
              >
                {t("public.manage.lookUpDifferent")}
              </Button>
            </div>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
