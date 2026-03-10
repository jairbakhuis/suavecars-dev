import { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Coupon, CouponInsert, useCreateCoupon, useUpdateCoupon } from "@/hooks/use-coupons";
import { generateCouponCode } from "@/lib/coupon-utils";
import { toast } from "sonner";
import { Loader2, Wand2, ChevronDown, Tag } from "lucide-react";
import { cn } from "@/lib/utils";

interface CouponFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  coupon?: Coupon | null;
}

type DiscountType = "percentage" | "fixed" | "conditional" | "free_day";
type UsageLimitType = "single" | "limited" | "unlimited";
type FreeDayMode = "one_time" | "recurring";

export function CouponFormDialog({ open, onOpenChange, coupon }: CouponFormDialogProps) {
  const createCoupon = useCreateCoupon();
  const updateCoupon = useUpdateCoupon();
  const isEditing = !!coupon;

  // Form state
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<DiscountType>("percentage");
  const [discountValue, setDiscountValue] = useState("");
  const [maxDiscountCap, setMaxDiscountCap] = useState("");
  const [conditionThreshold, setConditionThreshold] = useState("");
  const [conditionDiscountType, setConditionDiscountType] = useState<"percentage" | "fixed">("percentage");
  const [conditionDiscountValue, setConditionDiscountValue] = useState("");
  const [usageLimitType, setUsageLimitType] = useState<UsageLimitType>("unlimited");
  const [usageLimit, setUsageLimit] = useState("");
  const [hasExpiry, setHasExpiry] = useState(false);
  const [validFrom, setValidFrom] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [minRentalDays, setMinRentalDays] = useState("");
  const [minOrderValue, setMinOrderValue] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [codeError, setCodeError] = useState("");
  const [freeDayMode, setFreeDayMode] = useState<FreeDayMode>("one_time");
  const [freeDayMinimumDays, setFreeDayMinimumDays] = useState("3");
  const [hasRentalPeriod, setHasRentalPeriod] = useState(false);
  const [rentalPeriodStart, setRentalPeriodStart] = useState("");
  const [rentalPeriodEnd, setRentalPeriodEnd] = useState("");

  // Populate form when editing
  useEffect(() => {
    if (coupon) {
      setCode(coupon.code);
      setDescription(coupon.description || "");
      setDiscountType(coupon.discount_type);
      setDiscountValue(String(coupon.discount_value));
      setMaxDiscountCap(coupon.max_discount_cap ? String(coupon.max_discount_cap) : "");
      setConditionThreshold(coupon.condition_threshold ? String(coupon.condition_threshold) : "");
      setConditionDiscountType(coupon.condition_discount_type || "percentage");
      setConditionDiscountValue(coupon.condition_discount_value ? String(coupon.condition_discount_value) : "");
      setUsageLimitType(coupon.usage_limit_type);
      setUsageLimit(coupon.usage_limit ? String(coupon.usage_limit) : "");
      setHasExpiry(!!(coupon.valid_from || coupon.valid_until));
      setValidFrom(coupon.valid_from || "");
      setValidUntil(coupon.valid_until || "");
      setMinRentalDays(coupon.min_rental_days ? String(coupon.min_rental_days) : "");
      setMinOrderValue(coupon.min_order_value ? String(coupon.min_order_value) : "");
      setFreeDayMode(coupon.free_day_mode || "one_time");
      setFreeDayMinimumDays(coupon.free_day_minimum_days ? String(coupon.free_day_minimum_days) : "3");
      setHasRentalPeriod(!!(coupon.rental_period_start || coupon.rental_period_end));
      setRentalPeriodStart(coupon.rental_period_start || "");
      setRentalPeriodEnd(coupon.rental_period_end || "");
      if (coupon.min_rental_days || coupon.min_order_value) setAdvancedOpen(true);
    } else {
      resetForm();
    }
  }, [coupon, open]);

  const resetForm = () => {
    setCode("");
    setDescription("");
    setDiscountType("percentage");
    setDiscountValue("");
    setMaxDiscountCap("");
    setConditionThreshold("");
    setConditionDiscountType("percentage");
    setConditionDiscountValue("");
    setUsageLimitType("unlimited");
    setUsageLimit("");
    setHasExpiry(false);
    setValidFrom("");
    setValidUntil("");
    setMinRentalDays("");
    setMinOrderValue("");
    setAdvancedOpen(false);
    setCodeError("");
    setFreeDayMode("one_time");
    setFreeDayMinimumDays("3");
    setHasRentalPeriod(false);
    setRentalPeriodStart("");
    setRentalPeriodEnd("");
  };

  const handleCodeChange = (val: string) => {
    setCode(val.toUpperCase().replace(/[^A-Z0-9]/g, ""));
    setCodeError("");
  };

  const isFormValid = useMemo(() => {
    if (!code || code.length < 3 || code.length > 20) return false;
    if (discountType === "percentage") {
      const v = parseFloat(discountValue);
      if (!v || v < 1 || v > 100) return false;
    } else if (discountType === "fixed") {
      const v = parseFloat(discountValue);
      if (!v || v <= 0) return false;
    } else if (discountType === "conditional") {
      if (!conditionThreshold || parseFloat(conditionThreshold) <= 0) return false;
      if (!conditionDiscountValue || parseFloat(conditionDiscountValue) <= 0) return false;
      if (conditionDiscountType === "percentage") {
        const v = parseFloat(conditionDiscountValue);
        if (v < 1 || v > 100) return false;
      }
    } else if (discountType === "free_day") {
      const minDays = parseInt(freeDayMinimumDays);
      if (!minDays || minDays < 2) return false;
    }
    if (usageLimitType === "limited") {
      const v = parseInt(usageLimit);
      if (!v || v < 2) return false;
      if (isEditing && coupon && v < coupon.usage_count) return false;
    }
    if (hasExpiry && validFrom && validUntil && validUntil <= validFrom) return false;
    if (hasRentalPeriod && rentalPeriodStart && rentalPeriodEnd && rentalPeriodEnd <= rentalPeriodStart) return false;
    return true;
  }, [code, discountType, discountValue, conditionThreshold, conditionDiscountType, conditionDiscountValue, usageLimitType, usageLimit, hasExpiry, validFrom, validUntil, isEditing, coupon, freeDayMinimumDays, hasRentalPeriod, rentalPeriodStart, rentalPeriodEnd]);

  const handleSubmit = async () => {
    const payload: CouponInsert = {
      code: code.toUpperCase(),
      description: description || null,
      discount_type: discountType,
      discount_value: discountType === "free_day" ? 0 : (parseFloat(discountValue) || 0),
      max_discount_cap: discountType === "percentage" && maxDiscountCap ? parseFloat(maxDiscountCap) : null,
      condition_threshold: discountType === "conditional" ? parseFloat(conditionThreshold) || null : null,
      condition_discount_type: discountType === "conditional" ? conditionDiscountType : null,
      condition_discount_value: discountType === "conditional" ? parseFloat(conditionDiscountValue) || null : null,
      usage_limit_type: usageLimitType,
      usage_limit: usageLimitType === "limited" ? parseInt(usageLimit) || null : null,
      valid_from: hasExpiry && validFrom ? validFrom : null,
      valid_until: hasExpiry && validUntil ? validUntil : null,
      min_rental_days: discountType === "free_day" ? parseInt(freeDayMinimumDays) || 3 : (minRentalDays ? parseInt(minRentalDays) || null : null),
      min_order_value: discountType !== "conditional" && discountType !== "free_day" && minOrderValue ? parseFloat(minOrderValue) || null : null,
      is_active: true,
      free_day_mode: discountType === "free_day" ? freeDayMode : null,
      free_day_minimum_days: discountType === "free_day" ? parseInt(freeDayMinimumDays) || 3 : null,
      rental_period_start: hasRentalPeriod && rentalPeriodStart ? rentalPeriodStart : null,
      rental_period_end: hasRentalPeriod && rentalPeriodEnd ? rentalPeriodEnd : null,
    };

    try {
      if (isEditing && coupon) {
        await updateCoupon.mutateAsync({ id: coupon.id, ...payload } as any);
        toast.success(`Coupon ${code} updated`);
      } else {
        await createCoupon.mutateAsync(payload);
        toast.success(`Coupon ${code} created`);
      }
      onOpenChange(false);
    } catch (error: any) {
      if (error?.message?.includes("coupons_tenant_code_unique") || error?.code === "23505") {
        setCodeError("This code already exists. Try a different one.");
      } else {
        toast.error(error.message || "Failed to save coupon");
      }
    }
  };

  const isSaving = createCoupon.isPending || updateCoupon.isPending;

  // Live preview
  const previewCode = code || "YOUR-CODE";
  const previewDiscount = useMemo(() => {
    if (discountType === "percentage") {
      let s = `${discountValue || "—"}% off`;
      if (maxDiscountCap) s += ` · max $${maxDiscountCap} discount`;
      return s;
    }
    if (discountType === "fixed") return `$${discountValue || "—"} off`;
    if (discountType === "conditional") {
      const val = conditionDiscountValue || "—";
      const type = conditionDiscountType === "percentage" ? `${val}%` : `$${val}`;
      return `${type} off when order is above $${conditionThreshold || "—"}`;
    }
    if (discountType === "free_day") {
      const minDays = freeDayMinimumDays || "3";
      if (freeDayMode === "recurring") {
        return `1 free day per ${minDays} days booked`;
      }
      return `1 free day (min. ${minDays} days)`;
    }
    return "—";
  }, [discountType, discountValue, maxDiscountCap, conditionThreshold, conditionDiscountType, conditionDiscountValue, freeDayMode, freeDayMinimumDays]);

  const previewValidity = useMemo(() => {
    if (!hasExpiry) return "Always valid";
    if (validFrom && validUntil) return `${validFrom} – ${validUntil}`;
    if (validFrom) return `From ${validFrom}`;
    if (validUntil) return `Until ${validUntil}`;
    return "Always valid";
  }, [hasExpiry, validFrom, validUntil]);

  const previewUsage = useMemo(() => {
    if (usageLimitType === "single") return "Single use";
    if (usageLimitType === "limited") return `${usageLimit || "—"} uses max`;
    return "Unlimited";
  }, [usageLimitType, usageLimit]);

  const previewRestrictions = useMemo(() => {
    const parts: string[] = [];
    if (minRentalDays) parts.push(`Min. ${minRentalDays} rental days`);
    if (discountType !== "conditional" && minOrderValue) parts.push(`Min. order $${minOrderValue}`);
    return parts.join(" · ") || null;
  }, [minRentalDays, minOrderValue, discountType]);

  const isExpiredWarning = hasExpiry && validUntil && validUntil < new Date().toISOString().split("T")[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Coupon" : "Create Coupon"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {/* Section A: Code */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Coupon Code</Label>
              <div className="flex gap-2">
                <Input
                  value={code}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  placeholder="e.g. SUMMER20"
                  maxLength={20}
                  className={cn("font-mono uppercase", codeError && "border-destructive")}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCode(generateCouponCode())}
                  className="shrink-0"
                >
                  <Wand2 className="h-4 w-4 mr-1" />
                  Generate
                </Button>
              </div>
              {codeError && <p className="text-sm text-destructive">{codeError}</p>}
              {code && code.length < 3 && <p className="text-sm text-muted-foreground">Minimum 3 characters</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Description (optional)</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Summer promotion for returning customers"
                rows={2}
              />
            </div>
          </div>

          <Separator />

          {/* Section B: Discount Type */}
          <div className="space-y-3">
            <Label className="text-base font-semibold">Discount Type</Label>
            <div className="grid gap-2">
              {([
                { value: "percentage", title: "Percentage Discount", desc: "e.g. 20% off the total" },
                { value: "fixed", title: "Fixed Amount Off", desc: "e.g. $15 off the total" },
                { value: "conditional", title: "Conditional Discount", desc: "e.g. 10% off if order is over $50" },
                { value: "free_day", title: "Free Day Promotion", desc: "e.g. Book 3 days, pay for 2" },
              ] as const).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDiscountType(opt.value)}
                  className={cn(
                    "flex flex-col items-start gap-0.5 rounded-lg border p-3 text-left transition-colors",
                    discountType === opt.value
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "hover:bg-muted/50"
                  )}
                >
                  <span className="font-medium text-sm">{opt.title}</span>
                  <span className="text-xs text-muted-foreground">{opt.desc}</span>
                </button>
              ))}
            </div>

            {/* Discount fields based on type */}
            <div className="space-y-3 pl-1">
              {discountType === "percentage" && (
                <>
                  <div className="space-y-1.5">
                    <Label>Discount Percentage</Label>
                    <div className="relative">
                      <Input
                        type="number"
                        min={1}
                        max={100}
                        value={discountValue}
                        onChange={(e) => setDiscountValue(e.target.value)}
                        placeholder="20"
                        className="pr-8"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">%</span>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Maximum Discount Cap (optional)</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        value={maxDiscountCap}
                        onChange={(e) => setMaxDiscountCap(e.target.value)}
                        placeholder="50"
                        className="pl-7"
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">Limit the max dollar value of this discount. Leave blank for no cap.</p>
                  </div>
                </>
              )}

              {discountType === "fixed" && (
                <div className="space-y-1.5">
                  <Label>Discount Amount</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                    <Input
                      type="number"
                      min={0.01}
                      step="0.01"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                      placeholder="15"
                      className="pl-7"
                    />
                  </div>
                </div>
              )}

              {discountType === "conditional" && (
                <>
                  <div className="space-y-1.5">
                    <Label>Minimum Order Value</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                      <Input
                        type="number"
                        min={0.01}
                        step="0.01"
                        value={conditionThreshold}
                        onChange={(e) => setConditionThreshold(e.target.value)}
                        placeholder="50"
                        className="pl-7"
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">Discount only applies when the subtotal reaches this amount</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Discount Type</Label>
                    <div className="flex gap-1 rounded-lg border p-1">
                      {(["percentage", "fixed"] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setConditionDiscountType(t)}
                          className={cn(
                            "flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                            conditionDiscountType === t
                              ? "bg-primary text-primary-foreground"
                              : "hover:bg-muted"
                          )}
                        >
                          {t === "percentage" ? "Percentage" : "Fixed Amount"}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>{conditionDiscountType === "percentage" ? "Discount Percentage" : "Discount Amount"}</Label>
                    <div className="relative">
                      {conditionDiscountType === "fixed" && (
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                      )}
                      <Input
                        type="number"
                        min={conditionDiscountType === "percentage" ? 1 : 0.01}
                        max={conditionDiscountType === "percentage" ? 100 : undefined}
                        step={conditionDiscountType === "percentage" ? 1 : 0.01}
                        value={conditionDiscountValue}
                        onChange={(e) => setConditionDiscountValue(e.target.value)}
                        placeholder={conditionDiscountType === "percentage" ? "10" : "15"}
                        className={cn(conditionDiscountType === "fixed" && "pl-7", conditionDiscountType === "percentage" && "pr-8")}
                      />
                      {conditionDiscountType === "percentage" && (
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">%</span>
                      )}
                    </div>
                  </div>
                  {conditionThreshold && conditionDiscountValue && (
                    <p className="text-sm text-primary font-medium">
                      → {conditionDiscountType === "percentage" ? `${conditionDiscountValue}%` : `$${conditionDiscountValue}`} off when order is above ${conditionThreshold}
                    </p>
                  )}
                </>
              )}

              {discountType === "free_day" && (
                <>
                  <div className="space-y-3">
                    <Label>Free Day Mode</Label>
                    <div className="grid gap-2">
                      {([
                        { value: "one_time" as const, title: "One free day (once per booking)", desc: "Customer gets exactly 1 free day regardless of duration" },
                        { value: "recurring" as const, title: "Recurring free day", desc: "One free day for every X days booked" },
                      ]).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setFreeDayMode(opt.value)}
                          className={cn(
                            "flex flex-col items-start gap-0.5 rounded-lg border p-3 text-left transition-colors",
                            freeDayMode === opt.value
                              ? "border-primary bg-primary/5 ring-1 ring-primary"
                              : "hover:bg-muted/50"
                          )}
                        >
                          <span className="font-medium text-sm">{opt.title}</span>
                          <span className="text-xs text-muted-foreground">{opt.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Minimum Days Required</Label>
                    <Input
                      type="number"
                      min={2}
                      value={freeDayMinimumDays}
                      onChange={(e) => setFreeDayMinimumDays(e.target.value)}
                      placeholder="3"
                    />
                    <p className="text-xs text-muted-foreground">
                      {freeDayMode === "recurring"
                        ? `For every ${freeDayMinimumDays || "X"} days booked, 1 day is free`
                        : `Customer must book at least ${freeDayMinimumDays || "X"} days to get 1 free day`}
                    </p>
                  </div>
                  {freeDayMinimumDays && parseInt(freeDayMinimumDays) >= 2 && (
                    <div className="rounded-lg bg-primary/5 border border-primary/20 p-3 space-y-1">
                      <p className="text-sm font-medium text-primary">Preview Examples:</p>
                      {freeDayMode === "one_time" ? (
                        <>
                          <p className="text-xs text-muted-foreground">Book {freeDayMinimumDays} days → pay for {parseInt(freeDayMinimumDays) - 1}</p>
                          <p className="text-xs text-muted-foreground">Book {parseInt(freeDayMinimumDays) * 2} days → pay for {parseInt(freeDayMinimumDays) * 2 - 1}</p>
                        </>
                      ) : (
                        <>
                          <p className="text-xs text-muted-foreground">Book {freeDayMinimumDays} days → pay for {parseInt(freeDayMinimumDays) - 1} (1 free)</p>
                          <p className="text-xs text-muted-foreground">Book {parseInt(freeDayMinimumDays) * 2} days → pay for {parseInt(freeDayMinimumDays) * 2 - 2} (2 free)</p>
                          <p className="text-xs text-muted-foreground">Book {parseInt(freeDayMinimumDays) * 3} days → pay for {parseInt(freeDayMinimumDays) * 3 - 3} (3 free)</p>
                        </>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <Separator />

          {/* Section C: Usage Limits */}
          <div className="space-y-3">
            <Label className="text-base font-semibold">Usage Limits</Label>
            <div className="grid gap-2">
              {([
                { value: "single", title: "Single Use", desc: "This code can only be redeemed once, ever" },
                { value: "limited", title: "Limited Uses", desc: "Can be used a set number of times total" },
                { value: "unlimited", title: "Unlimited", desc: "No cap on how many times it can be used" },
              ] as const).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setUsageLimitType(opt.value)}
                  className={cn(
                    "flex flex-col items-start gap-0.5 rounded-lg border p-3 text-left transition-colors",
                    usageLimitType === opt.value
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "hover:bg-muted/50"
                  )}
                >
                  <span className="font-medium text-sm">{opt.title}</span>
                  <span className="text-xs text-muted-foreground">{opt.desc}</span>
                </button>
              ))}
            </div>
            {usageLimitType === "limited" && (
              <div className="space-y-1.5 pl-1">
                <Label>Maximum Uses</Label>
                <Input
                  type="number"
                  min={2}
                  value={usageLimit}
                  onChange={(e) => setUsageLimit(e.target.value)}
                  placeholder="100"
                />
                {isEditing && coupon && parseInt(usageLimit) < coupon.usage_count && parseInt(usageLimit) > 0 && (
                  <p className="text-sm text-destructive">Limit cannot be lower than current usage ({coupon.usage_count} uses).</p>
                )}
              </div>
            )}
            {isEditing && coupon && coupon.usage_count > 0 && (
              <p className="text-sm text-muted-foreground pl-1">Used {coupon.usage_count} time(s) so far</p>
            )}
          </div>

          <Separator />

          {/* Section D: Validity Period */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-base font-semibold">Validity Period</Label>
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">Set an expiry date</span>
                <Switch checked={hasExpiry} onCheckedChange={setHasExpiry} />
              </div>
            </div>
            {hasExpiry && (
              <div className="grid gap-3 sm:grid-cols-2 pl-1">
                <div className="space-y-1.5">
                  <Label>Valid From</Label>
                  <Input type="date" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Valid Until</Label>
                  <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
                </div>
                {validFrom && validUntil && validUntil <= validFrom && (
                  <p className="text-sm text-destructive sm:col-span-2">Valid Until must be after Valid From</p>
                )}
                {isExpiredWarning && (
                  <p className="text-sm text-yellow-600 dark:text-yellow-400 sm:col-span-2">
                    ⚠ This coupon will be immediately expired upon saving
                  </p>
                )}
              </div>
            )}
          </div>

          <Separator />

          {/* Section D2: Rental Period Restriction */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-base font-semibold">Applicable Rental Period</Label>
                <p className="text-xs text-muted-foreground mt-0.5">Restrict coupon to rentals within specific dates</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">Restrict by rental dates</span>
                <Switch checked={hasRentalPeriod} onCheckedChange={setHasRentalPeriod} />
              </div>
            </div>
            {hasRentalPeriod && (
              <div className="grid gap-3 sm:grid-cols-2 pl-1">
                <div className="space-y-1.5">
                  <Label>Rentals Starting From</Label>
                  <Input type="date" value={rentalPeriodStart} onChange={(e) => setRentalPeriodStart(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Rentals Ending By</Label>
                  <Input type="date" value={rentalPeriodEnd} onChange={(e) => setRentalPeriodEnd(e.target.value)} />
                </div>
                {rentalPeriodStart && rentalPeriodEnd && rentalPeriodEnd <= rentalPeriodStart && (
                  <p className="text-sm text-destructive sm:col-span-2">End date must be after start date</p>
                )}
                <p className="text-xs text-muted-foreground sm:col-span-2">
                  Only rentals whose dates fall within this window can use this coupon. This is separate from the coupon's own validity period above.
                </p>
              </div>
            )}
          </div>

          {/* Section E: Advanced Restrictions */}
          <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                <ChevronDown className={cn("h-4 w-4 transition-transform", advancedOpen && "rotate-180")} />
                Advanced Restrictions (optional)
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-3 pt-3 pl-1">
              <div className="space-y-1.5">
                <Label>Minimum Rental Days</Label>
                <Input
                  type="number"
                  min={1}
                  value={minRentalDays}
                  onChange={(e) => setMinRentalDays(e.target.value)}
                  placeholder="e.g. 3"
                />
                <p className="text-xs text-muted-foreground">Coupon only applies to rentals of at least this many days</p>
              </div>
              {discountType !== "conditional" && (
                <div className="space-y-1.5">
                  <Label>Minimum Order Value</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={minOrderValue}
                      onChange={(e) => setMinOrderValue(e.target.value)}
                      placeholder="e.g. 100"
                      className="pl-7"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">Coupon only applies when the subtotal meets this amount</p>
                </div>
              )}
            </CollapsibleContent>
          </Collapsible>

          <Separator />

          {/* Live Preview */}
          <div className="rounded-lg border-2 border-dashed border-primary/30 bg-primary/5 p-4 space-y-1">
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-primary" />
              <span className="font-mono font-bold text-primary">{previewCode}</span>
            </div>
            <p className="text-sm font-medium">{previewDiscount}</p>
            <p className="text-xs text-muted-foreground">{previewValidity}</p>
            {hasRentalPeriod && (rentalPeriodStart || rentalPeriodEnd) && (
              <p className="text-xs text-muted-foreground">
                Rentals: {rentalPeriodStart && rentalPeriodEnd ? `${rentalPeriodStart} – ${rentalPeriodEnd}` : rentalPeriodStart ? `From ${rentalPeriodStart}` : `Until ${rentalPeriodEnd}`}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              {previewUsage}
              {previewRestrictions && ` · ${previewRestrictions}`}
            </p>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={!isFormValid || isSaving}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? "Update Coupon" : "Save Coupon"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
