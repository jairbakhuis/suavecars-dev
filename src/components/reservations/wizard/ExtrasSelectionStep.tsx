import { useRentalExtras } from "@/hooks/use-rental-extras";
import { useVehicles } from "@/hooks/use-vehicles";
import { useCarModels } from "@/hooks/use-car-models";
import { useLocations } from "@/hooks/use-locations";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { calculateRentalDays } from "@/lib/pricing-utils";
import { Minus, Plus, Shield, Wrench, Sparkles, DollarSign } from "lucide-react";
import { StepProps, SelectedExtra } from "./types";

const categoryIcons: Record<string, React.ReactNode> = {
  insurance: <Shield className="h-4 w-4" />,
  equipment: <Wrench className="h-4 w-4" />,
  service: <Sparkles className="h-4 w-4" />,
  fee: <DollarSign className="h-4 w-4" />,
};

const categoryLabels: Record<string, string> = {
  insurance: "Insurance",
  equipment: "Equipment",
  service: "Services",
  fee: "Fees",
};

export function ExtrasSelectionStep({ state, setState }: StepProps) {
  const { data: extras = [] } = useRentalExtras();
  const { data: vehicles = [] } = useVehicles();
  const { data: carModels = [] } = useCarModels();
  const { data: locations = [] } = useLocations();

  const rentalDays = state.start_date && state.end_date
    ? calculateRentalDays(state.start_date, state.end_date)
    : 0;

  const getVehicleModel = (vehicleId: string) => {
    const vehicle = vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) return null;
    return carModels.find((m) => m.id === vehicle.car_model_id);
  };

  const getLocationFees = () => {
    const pickupLocation = locations.find((l) => l.id === state.pickup_location_id);
    const returnLocation = locations.find((l) => l.id === state.return_location_id);
    return {
      pickupFee: pickupLocation?.pickup_fee || 0,
      dropoffFee: returnLocation?.dropoff_fee || 0,
    };
  };

  const model = getVehicleModel(state.vehicle_id);
  const dailyRate = model?.daily_rate || 0;
  const { pickupFee, dropoffFee } = getLocationFees();
  const rentalSubtotal = rentalDays * dailyRate + pickupFee + dropoffFee;

  const extrasTotal = state.selectedExtras.reduce((sum, extra) => sum + extra.total_price, 0);
  const grandTotal = rentalSubtotal + extrasTotal;

  // Group extras by category
  const groupedExtras = extras.reduce((acc, extra) => {
    const category = extra.category || "other";
    if (!acc[category]) acc[category] = [];
    acc[category].push(extra);
    return acc;
  }, {} as Record<string, typeof extras>);

  const isExtraSelected = (extraId: string) => {
    return state.selectedExtras.some((e) => e.extra_id === extraId);
  };

  const getSelectedExtra = (extraId: string) => {
    return state.selectedExtras.find((e) => e.extra_id === extraId);
  };

  const calculateExtraPrice = (extra: typeof extras[0], quantity: number): number => {
    const flatFee = extra.flat_fee || 0;
    const dailyTotal = extra.daily_rate * rentalDays;
    return (flatFee + dailyTotal) * quantity;
  };

  const toggleExtra = (extra: typeof extras[0]) => {
    const isSelected = isExtraSelected(extra.id);
    
    if (isSelected) {
      setState((prev) => ({
        ...prev,
        selectedExtras: prev.selectedExtras.filter((e) => e.extra_id !== extra.id),
      }));
    } else {
      const totalPrice = calculateExtraPrice(extra, 1);
      const newExtra: SelectedExtra = {
        extra_id: extra.id,
        name: extra.name,
        quantity: 1,
        unit_price: extra.daily_rate > 0 ? extra.daily_rate : (extra.flat_fee || 0),
        total_price: totalPrice,
        is_daily: extra.daily_rate > 0,
      };
      setState((prev) => ({
        ...prev,
        selectedExtras: [...prev.selectedExtras, newExtra],
      }));
    }
  };

  const updateQuantity = (extraId: string, delta: number) => {
    const extra = extras.find((e) => e.id === extraId);
    if (!extra) return;

    setState((prev) => ({
      ...prev,
      selectedExtras: prev.selectedExtras.map((selected) => {
        if (selected.extra_id !== extraId) return selected;
        
        const newQuantity = Math.max(1, selected.quantity + delta);
        const newTotalPrice = calculateExtraPrice(extra, newQuantity);
        
        return {
          ...selected,
          quantity: newQuantity,
          total_price: newTotalPrice,
        };
      }),
    }));
  };

  return (
    <div className="space-y-6">
      {Object.entries(groupedExtras).map(([category, categoryExtras]) => (
        <div key={category} className="space-y-3">
          <div className="flex items-center gap-2">
            {categoryIcons[category]}
            <h3 className="font-semibold">{categoryLabels[category] || category}</h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {categoryExtras.map((extra) => {
              const isSelected = isExtraSelected(extra.id);
              const selectedExtra = getSelectedExtra(extra.id);
              const hasDaily = extra.daily_rate > 0;
              const hasFlat = (extra.flat_fee || 0) > 0;

              return (
                <Card
                  key={extra.id}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? "border-primary bg-primary/5" : "hover:border-primary/50"
                  }`}
                  onClick={() => toggleExtra(extra)}
                >
                  <CardHeader className="p-4 pb-2">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-3">
                        <Checkbox
                          checked={isSelected}
                          onClick={(e) => e.stopPropagation()}
                          onCheckedChange={() => toggleExtra(extra)}
                        />
                        <div>
                          <CardTitle className="text-sm font-medium">
                            {extra.name}
                          </CardTitle>
                          {extra.description && (
                            <CardDescription className="text-xs mt-1">
                              {extra.description}
                            </CardDescription>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        {hasDaily && (
                          <Badge variant="secondary" className="text-xs">
                            ${extra.daily_rate}/day
                          </Badge>
                        )}
                        {hasFlat && (
                          <Badge variant="outline" className="text-xs ml-1">
                            ${extra.flat_fee} flat
                          </Badge>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  {isSelected && selectedExtra && (
                    <CardContent className="p-4 pt-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Label className="text-xs text-muted-foreground">Qty:</Label>
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-6 w-6"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateQuantity(extra.id, -1);
                              }}
                            >
                              <Minus className="h-3 w-3" />
                            </Button>
                            <Input
                              type="number"
                              value={selectedExtra.quantity}
                              className="h-6 w-12 text-center text-sm"
                              readOnly
                              onClick={(e) => e.stopPropagation()}
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-6 w-6"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateQuantity(extra.id, 1);
                              }}
                            >
                              <Plus className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                        <span className="font-semibold">
                          ${selectedExtra.total_price.toFixed(2)}
                        </span>
                      </div>
                    </CardContent>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      ))}

      {extras.length === 0 && (
        <div className="text-center py-8 text-muted-foreground">
          No add-ons available. You can continue to the next step.
        </div>
      )}

      {/* Price Summary */}
      <div className="rounded-lg bg-muted p-4 space-y-2 mt-6">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Rental ({rentalDays} days @ ${dailyRate}/day)
          </span>
          <span>${(rentalDays * dailyRate).toFixed(2)}</span>
        </div>
        {pickupFee > 0 && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Pickup fee</span>
            <span>${pickupFee.toFixed(2)}</span>
          </div>
        )}
        {dropoffFee > 0 && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Drop-off fee</span>
            <span>${dropoffFee.toFixed(2)}</span>
          </div>
        )}
        {state.selectedExtras.map((extra) => (
          <div key={extra.extra_id} className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              {extra.name} (x{extra.quantity})
            </span>
            <span>${extra.total_price.toFixed(2)}</span>
          </div>
        ))}
        <div className="flex items-center justify-between border-t pt-2">
          <span className="font-medium">Total</span>
          <span className="text-xl font-bold">${grandTotal.toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}
