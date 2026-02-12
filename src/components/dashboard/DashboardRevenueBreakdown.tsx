import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { BarChart3, Car } from "lucide-react";
import { useCurrency } from "@/hooks/use-currency";

interface VehicleFinancials {
  vehicleId: string;
  licensePlate: string;
  income: number;
  costs: number;
}

interface ModelFinancials {
  modelId: string;
  brand: string;
  model: string;
  income: number;
  costs: number;
  vehicles: VehicleFinancials[];
}

interface DashboardRevenueBreakdownProps {
  modelFinancials: ModelFinancials[];
  isLoading?: boolean;
}

export function DashboardRevenueBreakdown({
  modelFinancials,
  isLoading,
}: DashboardRevenueBreakdownProps) {
  const { t } = useTranslation();
  const { format: formatCurrency } = useCurrency();

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            {t("dashboard.revenueByModel")}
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

  if (modelFinancials.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            {t("dashboard.revenueByModel")}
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
          <BarChart3 className="h-5 w-5" />
          {t("dashboard.revenueByModel")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Accordion type="multiple" className="w-full">
          {modelFinancials.map((model) => {
            const profit = model.income - model.costs;
            return (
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
                    <div className="flex items-center gap-4 text-sm">
                      <span className="text-green-600 dark:text-green-400">
                        +{formatCurrency(model.income)}
                      </span>
                      <span className="text-red-600 dark:text-red-400">
                        -{formatCurrency(model.costs)}
                      </span>
                      <Badge
                        variant={profit >= 0 ? "default" : "destructive"}
                        className="min-w-[80px] justify-center"
                      >
                        {profit >= 0 ? "+" : ""}
                        {formatCurrency(profit)}
                      </Badge>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="space-y-2 pl-6">
                    {model.vehicles.map((vehicle) => {
                      const vehicleProfit = vehicle.income - vehicle.costs;
                      return (
                        <div
                          key={vehicle.vehicleId}
                          className="flex items-center justify-between rounded-lg bg-muted/50 p-3"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-medium">
                              {vehicle.licensePlate}
                            </span>
                          </div>
                          <div className="flex items-center gap-4 text-sm">
                            <span className="text-green-600 dark:text-green-400">
                              +{formatCurrency(vehicle.income)}
                            </span>
                            <span className="text-red-600 dark:text-red-400">
                              -{formatCurrency(vehicle.costs)}
                            </span>
                            <Badge
                              variant={vehicleProfit >= 0 ? "outline" : "destructive"}
                              className="min-w-[80px] justify-center"
                            >
                              {vehicleProfit >= 0 ? "+" : ""}
                              {formatCurrency(vehicleProfit)}
                            </Badge>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      </CardContent>
    </Card>
  );
}
