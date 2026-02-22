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
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { calculateRentalDays } from "@/lib/pricing-utils";
import { Minus, Plus, Shield, Wrench, Sparkles, DollarSign, Percent, Tag } from "lucide-react";
import { StepProps, SelectedExtra, DiscountType, DiscountTarget } from "./types";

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
  const rentalCost = rentalDays * dailyRate;
  const deliveryFees = pickupFee + dropoffFee;

  const extrasTotal = state.selectedExtras.reduce((sum, extra) => sum + extra.total_price, 0);

  // Calculate discount amount
  const calculateDiscountAmount = () => {
    if (!state.discount.enabled || state.discount.value <= 0) return 0;
    
    const { type, value, target } = state.discount;
    let applicableAmount = 0;

    if (target === "rental") applicableAmount = rentalCost;
    else if (target === "delivery") applicableAmount = deliveryFees;
    else if (target === "both") applicableAmount = rentalCost + deliveryFees;
    else {
      // Target is an extra_id
      const extra = state.selectedExtras.find((e) => e.extra_id === target);
      applicableAmount = extra?.total_price || 0;
    }

    if (type === "percentage") {
      return Math.min(applicableAmount, applicableAmount * (value / 100));
    }
    return Math.min(applicableAmount, value);
  };

  const discountAmount = calculateDiscountAmount();
  const grandTotal = rentalCost + deliveryFees + extrasTotal - discountAmount;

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

  const updateDiscount = (updates: Partial<typeof state.discount>) => {
    setState((prev) => ({
      ...prev,
      discount: { ...prev.discount, ...updates },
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

      {/* Discount Section */}
      <Card className={state.discount.enabled ? "border-primary/50 bg-primary/5" : ""}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm flex items-center gap-2">
              <Tag className="h-4 w-4" />
              Discount / Special Rate
            </CardTitle>
            <Switch
              checked={state.discount.enabled}
              onCheckedChange={(checked) =>
                updateDiscount({ enabled: checked, value: checked ? state.discount.value : 0 })
              }
            />
          </div>
          <CardDescription className="text-xs">
            Apply a custom discount or special negotiated rate
          </CardDescription>
        </CardHeader>
        {state.discount.enabled && (
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              {/* Type */}
              <div className="space-y-1.5">
                <Label className="text-xs">Type</Label>
                <Select
                  value={state.discount.type}
                  onValueChange={(v) => updateDiscount({ type: v as DiscountType, value: 0 })}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fixed">
                      <span className="flex items-center gap-1"><DollarSign className="h-3 w-3" /> Fixed Amount</span>
                    </SelectItem>
                    <SelectItem value="percentage">
                      <span className="flex items-center gap-1"><Percent className="h-3 w-3" /> Percentage</span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Value */}
              <div className="space-y-1.5">
                <Label className="text-xs">
                  {state.discount.type === "percentage" ? "Percentage (%)" : "Amount ($)"}
                </Label>
                <Input
                  type="number"
                  min="0"
                  max={state.discount.type === "percentage" ? 100 : undefined}
                  step={state.discount.type === "percentage" ? 1 : 0.01}
                  className="h-9"
                  value={state.discount.value || ""}
                  onChange={(e) => updateDiscount({ value: parseFloat(e.target.value) || 0 })}
                  placeholder={state.discount.type === "percentage" ? "10" : "25.00"}
                />
              </div>

              {/* Target */}
              <div className="space-y-1.5">
                <Label className="text-xs">Apply to</Label>
                <Select
                  value={state.discount.target}
                  onValueChange={(v) => updateDiscount({ target: v as DiscountTarget })}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rental">Rental rate</SelectItem>
                    <SelectItem value="delivery">Delivery fees</SelectItem>
                    <SelectItem value="both">Rental + Delivery</SelectItem>
                    {state.selectedExtras.map((extra) => (
                      <SelectItem key={extra.extra_id} value={extra.extra_id}>
                        Add-on: {extra.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Discount label */}
            <div className="space-y-1.5">
              <Label className="text-xs">Reason / Label (optional)</Label>
              <Input
                className="h-9"
                value={state.discount.label}
                onChange={(e) => updateDiscount({ label: e.target.value })}
                placeholder="e.g. Returning customer, Corporate rate, Seasonal promo"
              />
            </div>

            {discountAmount > 0 && (
              <div className="flex items-center justify-between rounded-md bg-green-50 dark:bg-green-900/20 px-3 py-2 text-sm text-green-700 dark:text-green-300">
                <span>
                  Discount: {state.discount.type === "percentage" ? `${state.discount.value}%` : `$${state.discount.value.toFixed(2)}`}
                  {" "}on {state.discount.target === "both" ? "rental + delivery" : 
                    state.discount.target === "rental" || state.discount.target === "delivery" 
                      ? state.discount.target 
                      : state.selectedExtras.find(e => e.extra_id === state.discount.target)?.name || state.discount.target}
                </span>
                <span className="font-semibold">-${discountAmount.toFixed(2)}</span>
              </div>
            )}
          </CardContent>
        )}
      </Card>

      {/* Price Summary */}
      <div className="rounded-lg bg-muted p-4 space-y-2 mt-6">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Rental ({rentalDays} days @ ${dailyRate}/day)
          </span>
          <span>${rentalCost.toFixed(2)}</span>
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
        {discountAmount > 0 && (
          <div className="flex items-center justify-between text-sm text-green-600 dark:text-green-400">
            <span>
              Discount{state.discount.label ? `: ${state.discount.label}` : ""}
            </span>
            <span>-${discountAmount.toFixed(2)}</span>
          </div>
        )}
        <div className="flex items-center justify-between border-t pt-2">
          <span className="font-medium">Total</span>
          <span className="text-xl font-bold">${grandTotal.toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}
