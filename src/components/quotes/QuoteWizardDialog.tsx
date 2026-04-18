import { useState, useMemo, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { format, addDays } from "date-fns";
import { CalendarIcon, ChevronLeft, ChevronRight, FileText, Send, Minus, Plus } from "lucide-react";
import { useClients } from "@/hooks/use-clients";
import { useVehicles } from "@/hooks/use-vehicles";
import { useCarModels } from "@/hooks/use-car-models";
import { useRentalExtras } from "@/hooks/use-rental-extras";
import { useLocations } from "@/hooks/use-locations";
import { useBusinessSettings } from "@/hooks/use-settings";
import { useCurrency } from "@/hooks/use-currency";
import { useCreateQuote, useUpdateQuote, Quote } from "@/hooks/use-quotes";
import { calculateRentalDays, calculateReservationPricing } from "@/lib/pricing-utils";
import { combineDateAndTime } from "@/lib/date-time-utils";
import { TimeSelect } from "@/components/booking/TimeSelect";
import { toast } from "sonner";

interface QuoteWizardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultClientId?: string;
  editingQuote?: Quote | null;
}

interface QuoteExtra {
  extra_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  is_daily: boolean;
}

interface QuoteFormState {
  client_id: string;
  prospect_name: string;
  prospect_email: string;
  prospect_phone: string;
  start_date: Date | undefined;
  end_date: Date | undefined;
  pickup_time: string;
  return_time: string;
  pickup_location: string;
  dropoff_location: string;
  valid_until: Date;
  vehicle_id: string;
  daily_rate: number;
  extras: QuoteExtra[];
  discount_amount: number;
  discount_type: "fixed" | "percentage";
  discount_percentage: number;
  notes: string;
}

const initialState: QuoteFormState = {
  client_id: "",
  prospect_name: "",
  prospect_email: "",
  prospect_phone: "",
  start_date: undefined,
  end_date: undefined,
  pickup_time: "10:00",
  return_time: "10:00",
  pickup_location: "",
  dropoff_location: "",
  valid_until: addDays(new Date(), 7),
  vehicle_id: "",
  daily_rate: 0,
  extras: [],
  discount_amount: 0,
  discount_type: "fixed",
  discount_percentage: 0,
  notes: "",
};

export function QuoteWizardDialog({ open, onOpenChange, defaultClientId, editingQuote }: QuoteWizardDialogProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<QuoteFormState>(() => ({
    ...initialState,
    client_id: defaultClientId || "",
  }));
  const isEditing = !!editingQuote;

  // Hydrate form when editing
  useEffect(() => {
    if (open && editingQuote) {
      setForm({
        client_id: editingQuote.client_id || "",
        prospect_name: editingQuote.prospect_name || "",
        prospect_email: editingQuote.prospect_email || "",
        prospect_phone: editingQuote.prospect_phone || "",
        start_date: editingQuote.rental_start_date ? new Date(editingQuote.rental_start_date) : undefined,
        end_date: editingQuote.rental_end_date ? new Date(editingQuote.rental_end_date) : undefined,
        pickup_time: editingQuote.rental_start_date
          ? new Date(editingQuote.rental_start_date).toISOString().substring(11, 16)
          : "10:00",
        return_time: editingQuote.rental_end_date
          ? new Date(editingQuote.rental_end_date).toISOString().substring(11, 16)
          : "10:00",
        pickup_location: editingQuote.pickup_location || "",
        dropoff_location: editingQuote.dropoff_location || "",
        valid_until: editingQuote.valid_until ? new Date(editingQuote.valid_until) : addDays(new Date(), 7),
        vehicle_id: editingQuote.vehicle_id || "",
        daily_rate: editingQuote.daily_rate || 0,
        extras: Array.isArray(editingQuote.extras) ? editingQuote.extras as any : [],
        discount_amount: editingQuote.discount_amount || 0,
        discount_type: "fixed",
        discount_percentage: 0,
        notes: editingQuote.notes || "",
      });
      setStep(1);
    } else if (open && !editingQuote) {
      setForm({ ...initialState, client_id: defaultClientId || "" });
      setStep(1);
    }
  }, [open, editingQuote, defaultClientId]);

  const { data: clients = [] } = useClients();
  const { data: vehicles = [] } = useVehicles();
  const { data: carModels = [] } = useCarModels();
  const { data: extras = [] } = useRentalExtras();
  const { data: locations = [] } = useLocations();
  const { data: settings = [] } = useBusinessSettings();
  const { format: formatCurrency } = useCurrency();
  const createQuote = useCreateQuote();
  const updateQuote = useUpdateQuote();

  const taxRate = parseFloat(settings.find(s => s.key === "tax_rate")?.value || "0");
  const ratesIncludeTax = settings.find(s => s.key === "rates_include_tax")?.value === "true";
  const gracePeriodHours = parseFloat(settings.find(s => s.key === "grace_period_hours")?.value || "0");

  const selectedVehicle = vehicles.find(v => v.id === form.vehicle_id);
  const selectedModel = selectedVehicle ? carModels.find(m => m.id === selectedVehicle.car_model_id) : null;

  const rentalDays = useMemo(() => {
    if (!form.start_date || !form.end_date) return 0;
    const start = combineDateAndTime(form.start_date, form.pickup_time);
    const end = combineDateAndTime(form.end_date, form.return_time);
    return calculateRentalDays(start, end, gracePeriodHours);
  }, [form.start_date, form.end_date, form.pickup_time, form.return_time, gracePeriodHours]);

  const effectiveDiscountAmount = useMemo(() => {
    if (form.discount_type === "percentage" && form.discount_percentage > 0) {
      if (!form.start_date || !form.end_date || form.daily_rate <= 0) return 0;
      const start = combineDateAndTime(form.start_date, form.pickup_time);
      const end = combineDateAndTime(form.end_date, form.return_time);
      const extrasTotal = form.extras.reduce((sum, e) => sum + e.total_price, 0);
      const pickupLoc = locations.find(l => l.id === form.pickup_location);
      const dropoffLoc = locations.find(l => l.id === form.dropoff_location);
      // Calculate base pricing without discount to get the subtotal
      const base = calculateReservationPricing({
        startDate: start,
        endDate: end,
        gracePeriodHours,
        dailyRate: form.daily_rate,
        weeklyDiscountPct: selectedModel?.weekly_discount_percentage,
        monthlyDiscountPct: selectedModel?.monthly_discount_percentage,
        pickupFee: pickupLoc?.pickup_fee || 0,
        dropoffFee: dropoffLoc?.dropoff_fee || 0,
        extrasTotal,
        discountAmount: 0,
        taxRate,
        ratesIncludeTax,
      });
      return Math.round(base.subtotalBeforeDiscount * form.discount_percentage / 100 * 100) / 100;
    }
    return form.discount_amount;
  }, [form, locations, selectedModel, taxRate, ratesIncludeTax, gracePeriodHours]);

  const pricing = useMemo(() => {
    if (!form.start_date || !form.end_date || form.daily_rate <= 0) return null;
    const start = combineDateAndTime(form.start_date, form.pickup_time);
    const end = combineDateAndTime(form.end_date, form.return_time);
    const extrasTotal = form.extras.reduce((sum, e) => sum + e.total_price, 0);
    const pickupLoc = locations.find(l => l.id === form.pickup_location);
    const dropoffLoc = locations.find(l => l.id === form.dropoff_location);

    return calculateReservationPricing({
      startDate: start,
      endDate: end,
      gracePeriodHours,
      dailyRate: form.daily_rate,
      weeklyDiscountPct: selectedModel?.weekly_discount_percentage,
      monthlyDiscountPct: selectedModel?.monthly_discount_percentage,
      pickupFee: pickupLoc?.pickup_fee || 0,
      dropoffFee: dropoffLoc?.dropoff_fee || 0,
      extrasTotal,
      discountAmount: effectiveDiscountAmount,
      taxRate,
      ratesIncludeTax,
    });
  }, [form, locations, selectedModel, taxRate, ratesIncludeTax, gracePeriodHours, effectiveDiscountAmount]);

  const handleVehicleChange = (vehicleId: string) => {
    const vehicle = vehicles.find(v => v.id === vehicleId);
    const model = vehicle ? carModels.find(m => m.id === vehicle.car_model_id) : null;
    setForm(prev => ({
      ...prev,
      vehicle_id: vehicleId,
      daily_rate: model?.daily_rate || prev.daily_rate,
    }));
  };

  const toggleExtra = (extra: any, checked: boolean) => {
    if (checked) {
      const isDaily = extra.daily_rate > 0 && (!extra.flat_fee || extra.flat_fee === 0);
      const unitPrice = isDaily ? extra.daily_rate : (extra.flat_fee || 0);
      const totalPrice = isDaily ? unitPrice * Math.max(1, rentalDays) : unitPrice;
      setForm(prev => ({
        ...prev,
        extras: [...prev.extras, {
          extra_id: extra.id,
          name: extra.name,
          quantity: 1,
          unit_price: unitPrice,
          total_price: totalPrice,
          is_daily: isDaily,
        }],
      }));
    } else {
      setForm(prev => ({
        ...prev,
        extras: prev.extras.filter(e => e.extra_id !== extra.id),
      }));
    }
  };

  const updateExtraQty = (extraId: string, delta: number) => {
    setForm(prev => ({
      ...prev,
      extras: prev.extras.map(e => {
        if (e.extra_id !== extraId) return e;
        const newQty = Math.max(1, e.quantity + delta);
        const total = e.is_daily ? e.unit_price * newQty * Math.max(1, rentalDays) : e.unit_price * newQty;
        return { ...e, quantity: newQty, total_price: total };
      }),
    }));
  };

  const handleSave = async (sendAfterSave: boolean) => {
    const quoteData: any = {
      client_id: form.client_id || null,
      vehicle_id: form.vehicle_id || null,
      status: sendAfterSave ? "sent" : (isEditing ? editingQuote!.status : "draft"),
      prospect_name: !form.client_id ? form.prospect_name || null : null,
      prospect_email: !form.client_id ? form.prospect_email || null : null,
      prospect_phone: !form.client_id ? form.prospect_phone || null : null,
      valid_until: format(form.valid_until, "yyyy-MM-dd"),
      rental_start_date: form.start_date ? combineDateAndTime(form.start_date, form.pickup_time).toISOString() : null,
      rental_end_date: form.end_date ? combineDateAndTime(form.end_date, form.return_time).toISOString() : null,
      pickup_location: form.pickup_location || null,
      dropoff_location: form.dropoff_location || null,
      daily_rate: form.daily_rate || null,
      rental_days: rentalDays || null,
      extras: form.extras,
      discount_amount: effectiveDiscountAmount,
      subtotal: pricing?.subtotalAfterDiscount || null,
      tax_amount: pricing?.taxAmount || null,
      total_amount: pricing?.total || null,
      notes: form.notes || null,
      sent_at: sendAfterSave ? new Date().toISOString() : (isEditing ? editingQuote!.sent_at : null),
      sent_to_email: sendAfterSave ? (form.client_id ? clients.find(c => c.id === form.client_id)?.email : form.prospect_email) || null : (isEditing ? editingQuote!.sent_to_email : null),
    };

    try {
      if (isEditing) {
        await updateQuote.mutateAsync({ id: editingQuote!.id, ...quoteData });
        toast.success(sendAfterSave ? "Quote updated and sent" : "Quote updated");
      } else {
        await createQuote.mutateAsync(quoteData);
        toast.success(sendAfterSave ? "Quote created and sent" : "Quote saved as draft");
      }
      onOpenChange(false);
      setStep(1);
      setForm({ ...initialState });
    } catch (err) {
      toast.error(isEditing ? "Failed to update quote" : "Failed to create quote");
    }
  };

  const resetAndClose = () => {
    onOpenChange(false);
    setStep(1);
    setForm({ ...initialState });
  };

  const activeExtras = extras.filter(e => e.is_active);

  return (
    <Dialog open={open} onOpenChange={resetAndClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Quote" : "New Quote"} — Step {step} of 3</DialogTitle>
        </DialogHeader>

        {/* Step indicators */}
        <div className="flex gap-2 mb-4">
          {[1, 2, 3].map(s => (
            <div key={s} className={cn(
              "h-1.5 flex-1 rounded-full",
              s <= step ? "bg-primary" : "bg-muted"
            )} />
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Client</Label>
               <Select value={form.client_id || "none"} onValueChange={v => setForm(prev => ({ ...prev, client_id: v === "none" ? "" : v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Select client (optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No client — prospect</SelectItem>
                  {clients.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.first_name} {c.last_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {!form.client_id && (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Prospect Name</Label>
                  <Input value={form.prospect_name} onChange={e => setForm(prev => ({ ...prev, prospect_name: e.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label>Prospect Email</Label>
                  <Input type="email" value={form.prospect_email} onChange={e => setForm(prev => ({ ...prev, prospect_email: e.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label>Prospect Phone</Label>
                  <Input type="tel" value={form.prospect_phone} onChange={e => setForm(prev => ({ ...prev, prospect_phone: e.target.value }))} />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Pickup Date</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !form.start_date && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {form.start_date ? format(form.start_date, "PPP") : "Select date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={form.start_date} onSelect={d => setForm(prev => ({ ...prev, start_date: d }))} className="p-3 pointer-events-auto" />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label>Pickup Time</Label>
                <TimeSelect value={form.pickup_time} onChange={v => setForm(prev => ({ ...prev, pickup_time: v }))} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Return Date</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !form.end_date && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {form.end_date ? format(form.end_date, "PPP") : "Select date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={form.end_date} onSelect={d => setForm(prev => ({ ...prev, end_date: d }))} className="p-3 pointer-events-auto" />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label>Return Time</Label>
                <TimeSelect value={form.return_time} onChange={v => setForm(prev => ({ ...prev, return_time: v }))} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Pickup Location</Label>
                <Select value={form.pickup_location} onValueChange={v => setForm(prev => ({ ...prev, pickup_location: v }))}>
                  <SelectTrigger><SelectValue placeholder="Optional" /></SelectTrigger>
                  <SelectContent>
                    {locations.filter(l => l.is_active).map(l => (
                      <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Dropoff Location</Label>
                <Select value={form.dropoff_location} onValueChange={v => setForm(prev => ({ ...prev, dropoff_location: v }))}>
                  <SelectTrigger><SelectValue placeholder="Optional" /></SelectTrigger>
                  <SelectContent>
                    {locations.filter(l => l.is_active).map(l => (
                      <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Valid Until</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start text-left font-normal">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(form.valid_until, "PPP")}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={form.valid_until} onSelect={d => d && setForm(prev => ({ ...prev, valid_until: d }))} className="p-3 pointer-events-auto" />
                </PopoverContent>
              </Popover>
            </div>

            <div className="flex justify-end">
              <Button onClick={() => setStep(2)}>Next <ChevronRight className="ml-1 h-4 w-4" /></Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Vehicle</Label>
              <Select value={form.vehicle_id} onValueChange={handleVehicleChange}>
                <SelectTrigger><SelectValue placeholder="Select vehicle (optional)" /></SelectTrigger>
                <SelectContent>
                  {vehicles.filter(v => v.status !== "sold").map(v => {
                    const model = carModels.find(m => m.id === v.car_model_id);
                    return (
                      <SelectItem key={v.id} value={v.id}>
                        {model ? `${model.brand} ${model.model}` : "Unknown"} ({v.license_plate})
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Daily Rate</Label>
                <Input type="number" step="0.01" value={form.daily_rate || ""} onChange={e => setForm(prev => ({ ...prev, daily_rate: parseFloat(e.target.value) || 0 }))} />
              </div>
              <div className="space-y-2">
                <Label>Rental Days</Label>
                <Input value={rentalDays} disabled className="bg-muted" />
              </div>
            </div>

            {/* Extras */}
            {activeExtras.length > 0 && (
              <div className="space-y-2">
                <Label>Extras</Label>
                <div className="grid gap-2 max-h-48 overflow-y-auto">
                  {activeExtras.map(extra => {
                    const selected = form.extras.find(e => e.extra_id === extra.id);
                    const isDaily = extra.daily_rate > 0 && (!extra.flat_fee || extra.flat_fee === 0);
                    const price = isDaily ? extra.daily_rate : (extra.flat_fee || 0);
                    return (
                      <div key={extra.id} className="flex items-center justify-between border rounded-md p-2">
                        <div className="flex items-center gap-2">
                          <Checkbox
                            checked={!!selected}
                            onCheckedChange={c => toggleExtra(extra, !!c)}
                          />
                          <span className="text-sm">{extra.name}</span>
                          <Badge variant="secondary" className="text-xs">
                            {formatCurrency(price)}{isDaily ? "/day" : " flat"}
                          </Badge>
                        </div>
                        {selected && (
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => updateExtraQty(extra.id, -1)}>
                              <Minus className="h-3 w-3" />
                            </Button>
                            <span className="text-sm w-6 text-center">{selected.quantity}</span>
                            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => updateExtraQty(extra.id, 1)}>
                              <Plus className="h-3 w-3" />
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label>Discount</Label>
              <div className="flex gap-2">
                <Select value={form.discount_type} onValueChange={(v: "fixed" | "percentage") => setForm(prev => ({ ...prev, discount_type: v, discount_amount: 0, discount_percentage: 0 }))}>
                  <SelectTrigger className="w-[140px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fixed">Fixed amount</SelectItem>
                    <SelectItem value="percentage">Percentage (%)</SelectItem>
                  </SelectContent>
                </Select>
                {form.discount_type === "fixed" ? (
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={form.discount_amount || ""}
                    onChange={e => setForm(prev => ({ ...prev, discount_amount: parseFloat(e.target.value) || 0 }))}
                  />
                ) : (
                  <div className="flex items-center gap-2 flex-1">
                    <Input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      placeholder="0"
                      value={form.discount_percentage || ""}
                      onChange={e => setForm(prev => ({ ...prev, discount_percentage: Math.min(100, parseFloat(e.target.value) || 0) }))}
                    />
                    <span className="text-sm text-muted-foreground whitespace-nowrap">
                      {effectiveDiscountAmount > 0 && `= ${formatCurrency(effectiveDiscountAmount)}`}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Pricing Preview */}
            {pricing && (
              <Card>
                <CardHeader className="py-3"><CardTitle className="text-sm">Price Preview</CardTitle></CardHeader>
                <CardContent className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span>Rental ({rentalDays} days × {formatCurrency(form.daily_rate)})</span>
                    <span>{formatCurrency(pricing.fullRateRentalSubtotal)}</span>
                  </div>
                  {pricing.tieredDiscountAmount > 0 && (
                    <div className="flex justify-between text-green-600">
                      <span>{pricing.tieredDiscountLabel}</span>
                      <span>-{formatCurrency(pricing.tieredDiscountAmount)}</span>
                    </div>
                  )}
                  {pricing.extrasTotal > 0 && (
                    <div className="flex justify-between">
                      <span>Extras</span>
                      <span>{formatCurrency(pricing.extrasTotal)}</span>
                    </div>
                  )}
                  {pricing.pickupFee > 0 && (
                    <div className="flex justify-between">
                      <span>Pickup Fee</span>
                      <span>{formatCurrency(pricing.pickupFee)}</span>
                    </div>
                  )}
                  {pricing.dropoffFee > 0 && (
                    <div className="flex justify-between">
                      <span>Dropoff Fee</span>
                      <span>{formatCurrency(pricing.dropoffFee)}</span>
                    </div>
                  )}
                  {pricing.discountAmount > 0 && (
                    <div className="flex justify-between text-green-600">
                      <span>Discount{form.discount_type === "percentage" ? ` (${form.discount_percentage}%)` : ""}</span>
                      <span>-{formatCurrency(pricing.discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-muted-foreground pt-1 border-t">
                    <span>Tax {ratesIncludeTax ? "(incl.)" : ""}</span>
                    <span>{formatCurrency(pricing.taxAmount)}</span>
                  </div>
                  <div className="flex justify-between font-semibold pt-1 border-t">
                    <span>Total</span>
                    <span>{formatCurrency(pricing.total)}</span>
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(1)}><ChevronLeft className="mr-1 h-4 w-4" /> Back</Button>
              <Button onClick={() => setStep(3)}>Next <ChevronRight className="ml-1 h-4 w-4" /></Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            {/* Summary */}
            <Card>
              <CardContent className="pt-4 space-y-3 text-sm">
                {form.client_id ? (
                  <div><span className="text-muted-foreground">Client:</span> {clients.find(c => c.id === form.client_id)?.first_name} {clients.find(c => c.id === form.client_id)?.last_name}</div>
                ) : form.prospect_name ? (
                  <div><span className="text-muted-foreground">Prospect:</span> {form.prospect_name} {form.prospect_email && `(${form.prospect_email})`}</div>
                ) : null}
                {selectedVehicle && selectedModel && (
                  <div><span className="text-muted-foreground">Vehicle:</span> {selectedModel.brand} {selectedModel.model} ({selectedVehicle.license_plate})</div>
                )}
                {form.start_date && form.end_date && (
                  <div><span className="text-muted-foreground">Dates:</span> {format(form.start_date, "MMM d, yyyy")} {form.pickup_time} — {format(form.end_date, "MMM d, yyyy")} {form.return_time} ({rentalDays} days)</div>
                )}
                <div><span className="text-muted-foreground">Valid until:</span> {format(form.valid_until, "MMM d, yyyy")}</div>
                {pricing && (
                  <div className="pt-2 border-t font-semibold">Total: {formatCurrency(pricing.total)}</div>
                )}
              </CardContent>
            </Card>

            <div className="space-y-2">
              <Label>Notes / Terms</Label>
              <Textarea
                value={form.notes}
                onChange={e => setForm(prev => ({ ...prev, notes: e.target.value }))}
                placeholder="Custom terms or conditions..."
                rows={4}
              />
            </div>

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(2)}><ChevronLeft className="mr-1 h-4 w-4" /> Back</Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => handleSave(false)} disabled={createQuote.isPending || updateQuote.isPending}>
                  <FileText className="mr-1 h-4 w-4" /> {isEditing ? "Save Changes" : "Save as Draft"}
                </Button>
                <Button onClick={() => handleSave(true)} disabled={createQuote.isPending || updateQuote.isPending}>
                  <Send className="mr-1 h-4 w-4" /> {isEditing ? "Save & Send" : "Save & Send"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
