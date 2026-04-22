import { useRentalExtras } from "@/hooks/use-rental-extras";
import { useVehicles } from "@/hooks/use-vehicles";
import { useCarModels } from "@/hooks/use-car-models";
import { useLocations } from "@/hooks/use-locations";
import { useCustomerExceptions } from "@/hooks/use-customer-exceptions";
import { resolveCustomerPrice } from "@/lib/customer-exception-utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { calculateRentalDays, calculateTieredPricing } from "@/lib/pricing-utils";
import { combineDateAndTime } from "@/lib/date-time-utils";
import { useBusinessSettings } from "@/hooks/use-settings";
import { Minus, Plus, Shield, Wrench, Sparkles, DollarSign, Percent, Tag, Trash2 } from "lucide-react";
import { StepProps, SelectedExtra, DiscountType, DiscountTarget, DiscountConfig, initialDiscountConfig } from "./types";
import { useTranslation } from "react-i18next";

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
  const { t } = useTranslation();
  const { data: extras = [] } = useRentalExtras();
  const { data: vehicles = [] } = useVehicles();
  const { data: carModels = [] } = useCarModels();
  const { data: locations = [] } = useLocations();
  const { data: settings = [] } = useBusinessSettings();
  const { data: customerExceptions = [] } = useCustomerExceptions(state.client_id || undefined);

  const gracePeriodHours = parseFloat(settings.find(s => s.key === "grace_period_hours")?.value || "0");
  const rentalDays = state.start_date && state.end_date
    ? calculateRentalDays(
        combineDateAndTime(state.start_date, state.pickup_time),
        combineDateAndTime(state.end_date, state.return_time),
        gracePeriodHours
      )
    : 0;

  // Safe fallback for discounts array
  const discounts = state.discounts || [];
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
  
  const tiered = calculateTieredPricing(rentalDays, {
    dailyRate,
    weeklyDiscountPct: model?.weekly_discount_percentage,
    monthlyDiscountPct: model?.monthly_discount_percentage,
  });
  const fullRateRentalCost = tiered.fullRateTotal;
  const rentalCost = tiered.rentalTotal;
  const tieredDiscountAmount = tiered.tieredDiscountAmount;
  const tieredDiscountLabel = tiered.tierLabel;
  const tieredDiscountPct = tiered.discountPct;
  const deliveryFees = pickupFee + dropoffFee;

  const extrasTotal = state.selectedExtras.reduce((sum, extra) => sum + extra.total_price, 0);

  // Calculate total discount from all discount rows
  const calculateSingleDiscountAmount = (discount: DiscountConfig) => {
    if (!discount.enabled || discount.value <= 0) return 0;

    const { type, value, target } = discount;
    let applicableAmount = 0;

    if (target === "entire_reservation") applicableAmount = rentalCost + deliveryFees + extrasTotal;
    else if (target === "rental") applicableAmount = rentalCost;
    else if (target === "pickup") applicableAmount = pickupFee;
    else if (target === "dropoff") applicableAmount = dropoffFee;
    else if (target === "delivery" || target === "both") applicableAmount = deliveryFees;
    else {
      const extra = state.selectedExtras.find((e) => e.extra_id === target);
      applicableAmount = extra?.total_price || 0;
    }

    if (type === "percentage") {
      return Math.min(applicableAmount, applicableAmount * (value / 100));
    }
    return Math.min(applicableAmount, value);
  };

  const totalDiscountAmount = discounts.reduce(
    (sum, d) => sum + calculateSingleDiscountAmount(d), 0
  );
  const grandTotal = fullRateRentalCost + deliveryFees + extrasTotal - tieredDiscountAmount - totalDiscountAmount;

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

  const calculateExtraPrice = (extra: typeof extras[0], quantity: number, resolvedUnitPrice?: number): number => {
    const hasDaily = extra.daily_rate > 0;
    if (resolvedUnitPrice !== undefined) {
      // Use the resolved (exception) price
      if (hasDaily) {
        return resolvedUnitPrice * rentalDays * quantity;
      }
      return resolvedUnitPrice * quantity;
    }
    // Fallback to original price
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
        // Remove any discounts targeting this extra
        discounts: prev.discounts.filter((d) => d.target !== extra.id),
      }));
    } else {
      // Resolve exception pricing
      const hasDaily = extra.daily_rate > 0;
      const normalUnitPrice = hasDaily ? extra.daily_rate : (extra.flat_fee || 0);
      const resolved = resolveCustomerPrice(customerExceptions, extra.id, normalUnitPrice);
      const effectiveUnitPrice = resolved.price;
      const totalPrice = calculateExtraPrice(extra, 1, effectiveUnitPrice);
      
      const newExtra: SelectedExtra = {
        extra_id: extra.id,
        name: extra.name,
        quantity: 1,
        unit_price: effectiveUnitPrice,
        total_price: totalPrice,
        is_daily: hasDaily,
        // Store exception info for persistence
        original_price: resolved.exception ? normalUnitPrice : undefined,
        exception_type: resolved.exception?.exception_type,
        exception_id: resolved.exception?.id,
        savings_amount: resolved.savings > 0 ? resolved.savings : undefined,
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
        // Use the stored unit_price (which is already the resolved exception price)
        const newTotalPrice = selected.is_daily 
          ? selected.unit_price * rentalDays * newQuantity
          : selected.unit_price * newQuantity;
        
        return {
          ...selected,
          quantity: newQuantity,
          total_price: newTotalPrice,
        };
      }),
    }));
  };

  const addDiscountRow = () => {
    setState((prev) => ({
      ...prev,
      discounts: [...prev.discounts, { ...initialDiscountConfig }],
    }));
  };

  const updateDiscountRow = (index: number, updates: Partial<DiscountConfig>) => {
    setState((prev) => ({
      ...prev,
      discounts: prev.discounts.map((d, i) => i === index ? { ...d, ...updates } : d),
    }));
  };

  const removeDiscountRow = (index: number) => {
    setState((prev) => ({
      ...prev,
      discounts: prev.discounts.filter((_, i) => i !== index),
    }));
  };

  const getTargetLabel = (target: string) => {
    if (target === "entire_reservation") return "entire reservation";
    if (target === "rental") return "rental rate";
    if (target === "pickup") return "pickup fee";
    if (target === "dropoff") return "drop-off fee";
    if (target === "delivery" || target === "both") return "delivery fees";
    const extra = state.selectedExtras.find(e => e.extra_id === target);
    return extra?.name || target;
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

              // Resolve exception pricing
              const normalUnitPrice = hasDaily ? extra.daily_rate : (extra.flat_fee || 0);
              const resolved = resolveCustomerPrice(customerExceptions, extra.id, normalUnitPrice);
              const hasException = resolved.exception !== null;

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
                          {hasException && (
                            <div className="flex items-center gap-1 mt-1 text-xs text-primary">
                              <Tag className="h-3 w-3" />
                              <span>{t("exceptions.specialPricingApplied", "Special pricing applied")}</span>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        {hasException ? (
                          <div>
                            {resolved.price === 0 ? (
                              <Badge variant="secondary" className="text-xs bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                                FREE
                              </Badge>
                            ) : (
                              <Badge variant="secondary" className="text-xs">
                                ${resolved.price}{hasDaily ? "/day" : " flat"}
                              </Badge>
                            )}
                            <p className="text-xs text-muted-foreground line-through mt-0.5">
                              ${normalUnitPrice}{hasDaily ? "/day" : " flat"}
                            </p>
                          </div>
                        ) : (
                          <>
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
                          </>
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

      {/* Discounts Section */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm flex items-center gap-2">
              <Tag className="h-4 w-4" />
              Discounts / Special Rates
            </CardTitle>
            <Button variant="outline" size="sm" onClick={addDiscountRow}>
              <Plus className="mr-1 h-3 w-3" />
              Add Discount
            </Button>
          </div>
          <CardDescription className="text-xs">
            Apply one or more discounts to the rental or individual add-ons
          </CardDescription>
        </CardHeader>
        {discounts.length > 0 && (
          <CardContent className="space-y-4">
            {discounts.map((discount, index) => {
              const amt = calculateSingleDiscountAmount(discount);
              return (
                <div key={index} className="border rounded-lg p-3 space-y-3 bg-muted/30">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">Discount {index + 1}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-destructive hover:text-destructive"
                      onClick={() => removeDiscountRow(index)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {/* Type */}
                    <div className="space-y-1.5">
                      <Label className="text-xs">Type</Label>
                      <Select
                        value={discount.type}
                        onValueChange={(v) => updateDiscountRow(index, { type: v as DiscountType, value: 0 })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="fixed">
                            <span className="flex items-center gap-1"><DollarSign className="h-3 w-3" /> Fixed</span>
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
                        {discount.type === "percentage" ? "% off" : "Amount ($)"}
                      </Label>
                      <Input
                        type="number"
                        min="0"
                        max={discount.type === "percentage" ? 100 : undefined}
                        step={discount.type === "percentage" ? 1 : 0.01}
                        className="h-9"
                        value={discount.value || ""}
                        onChange={(e) => updateDiscountRow(index, { value: parseFloat(e.target.value) || 0 })}
                        placeholder={discount.type === "percentage" ? "10" : "25.00"}
                      />
                    </div>

                    {/* Target */}
                    <div className="space-y-1.5">
                      <Label className="text-xs">Apply to</Label>
                      <Select
                        value={discount.target}
                        onValueChange={(v) => updateDiscountRow(index, { target: v as DiscountTarget })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="entire_reservation">Entire reservation</SelectItem>
                          <SelectItem value="rental">Rental rate</SelectItem>
                          {pickupFee > 0 && <SelectItem value="pickup">Pickup fee</SelectItem>}
                          {dropoffFee > 0 && <SelectItem value="dropoff">Drop-off fee</SelectItem>}
                          {state.selectedExtras.map((extra) => (
                            <SelectItem key={extra.extra_id} value={extra.extra_id}>
                              {extra.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Label */}
                  <div className="space-y-1.5">
                    <Label className="text-xs">Reason (optional)</Label>
                    <Input
                      className="h-9"
                      value={discount.label}
                      onChange={(e) => updateDiscountRow(index, { label: e.target.value })}
                      placeholder="e.g. Returning customer, Corporate rate"
                    />
                  </div>

                  {amt > 0 && (
                    <div className="flex items-center justify-between rounded-md bg-green-50 dark:bg-green-900/20 px-3 py-1.5 text-sm text-green-700 dark:text-green-300">
                      <span>
                        {discount.type === "percentage" ? `${discount.value}%` : `$${discount.value.toFixed(2)}`}
                        {" "}off {getTargetLabel(discount.target)}
                      </span>
                      <span className="font-semibold">-${amt.toFixed(2)}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        )}
      </Card>

      {/* Price Summary */}
      <div className="rounded-lg bg-muted p-4 space-y-2 mt-6">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Rental ({rentalDays} days @ ${dailyRate}/day)
          </span>
          <span>${fullRateRentalCost.toFixed(2)}</span>
        </div>
        {tieredDiscountAmount > 0 && (
          <div className="flex items-center justify-between text-sm text-green-600 dark:text-green-400">
            <span>{tieredDiscountLabel}</span>
            <span>-${tieredDiscountAmount.toFixed(2)}</span>
          </div>
        )}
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
        {discounts.map((discount, index) => {
          const amt = calculateSingleDiscountAmount(discount);
          if (amt <= 0) return null;
          return (
            <div key={index} className="flex items-center justify-between text-sm text-green-600 dark:text-green-400">
              <span>
                Discount{discount.label ? `: ${discount.label}` : ""} ({getTargetLabel(discount.target)})
              </span>
              <span>-${amt.toFixed(2)}</span>
            </div>
          );
        })}
        <div className="flex items-center justify-between border-t pt-2">
          <span className="font-medium">Total</span>
          <span className="text-xl font-bold">${grandTotal.toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}
