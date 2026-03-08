import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Car, Percent } from "lucide-react";

interface VehicleOccupancy {
  vehicleId: string;
  licensePlate: string;
  confirmedDays: number;
  rentedDays: number;
  maintenanceDays: number;
  totalDays: number;
  occupancy: number;
}

interface ModelOccupancy {
  modelId: string;
  brand: string;
  model: string;
  avgOccupancy: number;
  vehicles: VehicleOccupancy[];
}

interface DashboardOccupancyBreakdownProps {
  modelOccupancy: ModelOccupancy[];
  isLoading?: boolean;
  periodLabel?: string;
}

function getOccupancyColor(pct: number) {
  if (pct >= 75) return "text-green-600 dark:text-green-400";
  if (pct >= 50) return "text-yellow-600 dark:text-yellow-400";
  return "text-red-600 dark:text-red-400";
}

function getProgressColor(pct: number) {
  if (pct >= 75) return "[&>div]:bg-green-500";
  if (pct >= 50) return "[&>div]:bg-yellow-500";
  return "[&>div]:bg-red-500";
}

function getBadgeVariant(pct: number): "default" | "destructive" | "outline" {
  if (pct >= 75) return "default";
  if (pct >= 50) return "outline";
  return "destructive";
}

export function DashboardOccupancyBreakdown({
  modelOccupancy,
  isLoading,
  periodLabel,
}: DashboardOccupancyBreakdownProps) {
  const { t } = useTranslation();

  const title = `Vehicle Occupancy${periodLabel ? ` — ${periodLabel}` : ""}`;

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Percent className="h-5 w-5" />
            {title}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-muted-foreground">
            {t("common.loading")}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (modelOccupancy.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Percent className="h-5 w-5" />
            {title}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-muted-foreground">
            {t("common.noData")}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Percent className="h-5 w-5" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Accordion type="multiple" className="w-full">
          {modelOccupancy.map((model) => (
            <AccordionItem key={model.modelId} value={model.modelId}>
              <AccordionTrigger className="hover:no-underline">
                <div className="flex flex-1 items-center justify-between pr-4">
                  <div className="flex items-center gap-2">
                    <Car className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">
                      {model.brand} {model.model}
                    </span>
                    <Badge variant="outline" className="ml-2">
                      {model.vehicles.length} {t("fleet.vehicles").toLowerCase()}
                    </Badge>
                  </div>
                  <Badge
                    variant={getBadgeVariant(model.avgOccupancy)}
                    className="min-w-[60px] justify-center"
                  >
                    {Math.round(model.avgOccupancy)}%
                  </Badge>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <div className="space-y-3 pl-6">
                  {model.vehicles.map((vehicle) => (
                    <div
                      key={vehicle.vehicleId}
                      className="rounded-lg bg-muted/50 p-3"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-mono text-sm font-medium">
                          {vehicle.licensePlate}
                        </span>
                        <div className="flex items-center gap-3 text-xs">
                          {vehicle.rentedDays > 0 && (
                            <span className="text-green-600 dark:text-green-400">
                              {vehicle.rentedDays}d rented
                            </span>
                          )}
                          {vehicle.confirmedDays > 0 && (
                            <span className="text-blue-600 dark:text-blue-400">
                              {vehicle.confirmedDays}d confirmed
                            </span>
                          )}
                          {vehicle.maintenanceDays > 0 && (
                            <span className="text-muted-foreground">
                              {vehicle.maintenanceDays}d maintenance
                            </span>
                          )}
                          <span className="text-muted-foreground">
                            / {vehicle.totalDays}d
                          </span>
                          <span className={`font-semibold ${getOccupancyColor(vehicle.occupancy)}`}>
                            {Math.round(vehicle.occupancy)}%
                          </span>
                        </div>
                      </div>
                      <Progress
                        value={Math.min(vehicle.occupancy, 100)}
                        className={`h-2 ${getProgressColor(vehicle.occupancy)}`}
                      />
                    </div>
                  ))}
                </div>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </CardContent>
    </Card>
  );
}
