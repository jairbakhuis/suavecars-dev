import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Gauge, Route, Car, Users } from "lucide-react";
import { useAnalyticsContext } from "@/contexts/AnalyticsContext";
import { useMileageAnalytics } from "@/hooks/use-mileage-analytics";
import { generateCsvString, downloadCsv } from "@/lib/export/csv-utils";
import { format } from "date-fns";

const PAGE_SIZE = 25;

function formatKm(value: number) {
  return `${value.toLocaleString()} km`;
}

export function MileageTab() {
  const { dateRange, setExportFn } = useAnalyticsContext();
  const { data, isLoading } = useMileageAnalytics(dateRange);
  const [vehiclePage, setVehiclePage] = useState(0);
  const [reservationPage, setReservationPage] = useState(0);

  useEffect(() => {
    if (!data) { setExportFn(null); return; }
    setExportFn(() => {
      const headers = ["Reservation", "Customer", "Vehicle", "Plate", "Start Date", "End Date", "Days", "Start KM", "End KM", "KM Driven", "KM/Day"];
      const rows = data.byReservation.map((r) => [
        r.reservationNumber, r.customerName, r.vehicleName, r.plate,
        format(new Date(r.startDate), "yyyy-MM-dd"),
        format(new Date(r.endDate), "yyyy-MM-dd"),
        String(r.days), String(r.startMileage), String(r.endMileage),
        String(r.km), String(r.kmPerDay),
      ]);
      downloadCsv(generateCsvString(headers, rows), `mileage-${format(dateRange.from, "yyyy-MM-dd")}.csv`);
    });
    return () => setExportFn(null);
  }, [data, dateRange, setExportFn]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
        </div>
        <Skeleton className="h-96 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  if (!data || data.totalRentals === 0) {
    return (
      <p className="text-center text-muted-foreground py-20">
        No mileage data for this period. Mileage is captured from completed contracts with start and end odometer readings.
      </p>
    );
  }

  const kpis = [
    { icon: Route, label: "Total KM Driven", value: formatKm(data.totalKm) },
    { icon: Car, label: "Completed Rentals", value: data.totalRentals.toLocaleString() },
    { icon: Gauge, label: "Avg KM / Rental", value: formatKm(data.avgKmPerRental) },
    { icon: Users, label: "Avg KM / Day", value: formatKm(data.avgKmPerDay) },
  ];

  const pagedVehicles = data.byVehicle.slice(vehiclePage * PAGE_SIZE, (vehiclePage + 1) * PAGE_SIZE);
  const pagedReservations = data.byReservation.slice(reservationPage * PAGE_SIZE, (reservationPage + 1) * PAGE_SIZE);
  const vehiclePages = Math.ceil(data.byVehicle.length / PAGE_SIZE);
  const reservationPages = Math.ceil(data.byReservation.length / PAGE_SIZE);

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {kpis.map((k) => (
          <Card key={k.label}>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="rounded-lg bg-accent/10 p-2 shrink-0">
                <k.icon className="h-5 w-5 text-accent" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground truncate">{k.label}</p>
                <p className="text-lg font-bold tracking-tight truncate">{k.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* KM per Vehicle */}
      <Card>
        <CardHeader>
          <CardTitle>KM per Vehicle</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Vehicle</TableHead>
                  <TableHead>Plate</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Rentals</TableHead>
                  <TableHead className="text-right">Total KM</TableHead>
                  <TableHead className="text-right">Avg KM/Rental</TableHead>
                  <TableHead className="text-right">Avg KM/Day</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedVehicles.map((v) => (
                  <TableRow key={v.vehicleId}>
                    <TableCell className="font-medium">{v.name}</TableCell>
                    <TableCell className="text-muted-foreground">{v.plate}</TableCell>
                    <TableCell className="text-muted-foreground">{v.category}</TableCell>
                    <TableCell className="text-right">{v.rentals}</TableCell>
                    <TableCell className="text-right font-semibold">{formatKm(v.totalKm)}</TableCell>
                    <TableCell className="text-right">{formatKm(v.avgKmPerRental)}</TableCell>
                    <TableCell className="text-right">{formatKm(v.avgKmPerDay)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {vehiclePages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <p className="text-sm text-muted-foreground">
                Page {vehiclePage + 1} of {vehiclePages}
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={vehiclePage === 0} onClick={() => setVehiclePage((p) => p - 1)}>Previous</Button>
                <Button variant="outline" size="sm" disabled={vehiclePage >= vehiclePages - 1} onClick={() => setVehiclePage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* KM per Reservation (per customer) */}
      <Card>
        <CardHeader>
          <CardTitle>KM per Reservation</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reservation</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Vehicle</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead className="text-right">Days</TableHead>
                  <TableHead className="text-right">Start KM</TableHead>
                  <TableHead className="text-right">End KM</TableHead>
                  <TableHead className="text-right">KM Driven</TableHead>
                  <TableHead className="text-right">KM/Day</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedReservations.map((r) => (
                  <TableRow key={r.reservationId}>
                    <TableCell className="font-medium">{r.reservationNumber}</TableCell>
                    <TableCell>{r.customerName}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {r.vehicleName}
                      <span className="block text-xs">{r.plate}</span>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                      {format(new Date(r.startDate), "MMM d")} – {format(new Date(r.endDate), "MMM d, yyyy")}
                    </TableCell>
                    <TableCell className="text-right">{r.days}</TableCell>
                    <TableCell className="text-right text-muted-foreground">{r.startMileage.toLocaleString()}</TableCell>
                    <TableCell className="text-right text-muted-foreground">{r.endMileage.toLocaleString()}</TableCell>
                    <TableCell className="text-right font-semibold">{formatKm(r.km)}</TableCell>
                    <TableCell className="text-right">{formatKm(r.kmPerDay)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {reservationPages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <p className="text-sm text-muted-foreground">
                Page {reservationPage + 1} of {reservationPages}
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={reservationPage === 0} onClick={() => setReservationPage((p) => p - 1)}>Previous</Button>
                <Button variant="outline" size="sm" disabled={reservationPage >= reservationPages - 1} onClick={() => setReservationPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
