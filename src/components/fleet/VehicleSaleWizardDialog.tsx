import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { useCreateInvoice } from "@/hooks/use-invoices";
import { useCreatePaymentRecord } from "@/hooks/use-payment-records";
import { useUpdateVehicle, Vehicle } from "@/hooks/use-vehicles";
import { useTenant } from "@/contexts/TenantContext";
import { useCurrency } from "@/hooks/use-currency";
import { insertInvoiceItems } from "@/hooks/use-invoice-items";
import { Car, CalendarIcon, DollarSign, CreditCard, Check } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface VehicleSaleWizardDialogProps {
  vehicle: Vehicle | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prefillAmount?: number | null;
  onComplete?: () => void;
}

export function VehicleSaleWizardDialog({
  vehicle,
  open,
  onOpenChange,
  prefillAmount,
  onComplete,
}: VehicleSaleWizardDialogProps) {
  const { t } = useTranslation();
  const { tenantId } = useTenant();
  const { format: formatCurrency } = useCurrency();
  const createInvoice = useCreateInvoice();
  const createPaymentRecord = useCreatePaymentRecord();
  const updateVehicle = useUpdateVehicle();

  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 1: Sale details
  const [salePrice, setSalePrice] = useState<number>(prefillAmount || 0);
  const [saleDate, setSaleDate] = useState<Date>(new Date());
  const [buyerName, setBuyerName] = useState("");
  const [notes, setNotes] = useState("");

  // Step 2: Payment
  const [registerPayment, setRegisterPayment] = useState(true);
  const [paymentType, setPaymentType] = useState<"full" | "partial">("full");
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState("cash");

  // Reset when vehicle changes
  const resetForm = () => {
    setStep(1);
    setSalePrice(prefillAmount || 0);
    setSaleDate(new Date());
    setBuyerName("");
    setNotes("");
    setRegisterPayment(true);
    setPaymentType("full");
    setPaymentAmount(0);
    setPaymentMethod("cash");
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) resetForm();
    onOpenChange(open);
  };

  const vehicleName = vehicle?.car_models
    ? `${vehicle.car_models.brand} ${vehicle.car_models.model}`
    : "Vehicle";

  const handleNext = () => {
    if (salePrice <= 0) {
      toast.error("Please enter a valid sale price");
      return;
    }
    setPaymentAmount(salePrice);
    setStep(2);
  };

  const handleSubmit = async () => {
    if (!vehicle || !tenantId) return;

    setIsSubmitting(true);
    try {
      const actualPayment = registerPayment
        ? paymentType === "full"
          ? salePrice
          : paymentAmount
        : 0;

      const paymentStatus = !registerPayment
        ? "pending"
        : actualPayment >= salePrice
        ? "paid"
        : actualPayment > 0
        ? "partial"
        : "pending";

      const saleDateStr = format(saleDate, "yyyy-MM-dd");

      // Create sale invoice
      const createdInvoice = await createInvoice.mutateAsync({
        reservation_id: null as any,
        client_id: vehicle.id, // Use vehicle ID as pseudo-client for sale invoices
        subtotal: salePrice,
        tax_amount: 0,
        discount_amount: 0,
        total_amount: salePrice,
        amount_paid: actualPayment,
        payment_status: paymentStatus as any,
        due_date: null,
        paid_at: paymentStatus === "paid" ? new Date().toISOString() : null,
        payment_method: registerPayment ? paymentMethod : null,
        notes: [
          `Vehicle Sale: ${vehicleName} (${vehicle.license_plate})`,
          buyerName ? `Buyer: ${buyerName}` : null,
          notes || null,
        ].filter(Boolean).join("\n"),
        invoice_type: "sale" as any,
        deposit_received: null,
        deposit_applied: null,
        paid_date: paymentStatus === "paid" ? saleDateStr : null,
        invoice_date: saleDateStr,
        vehicle_id: vehicle.id,
      } as any);

      // Insert line items
      if (createdInvoice?.id && tenantId) {
        await insertInvoiceItems(createdInvoice.id, tenantId, [
          {
            description: `Vehicle Sale - ${vehicleName} (${vehicle.license_plate})`,
            quantity: 1,
            unit_amount: salePrice,
            total_amount: salePrice,
            line_type: "other",
          },
        ]);
      }

      // Record payment if applicable
      if (registerPayment && actualPayment > 0 && createdInvoice?.id) {
        await createPaymentRecord.mutateAsync({
          invoice_id: createdInvoice.id,
          amount: actualPayment,
          payment_date: saleDateStr,
          payment_method: paymentMethod,
          notes: `Initial payment for vehicle sale`,
        });
      }

      // Update vehicle status to sold
      await updateVehicle.mutateAsync({
        id: vehicle.id,
        status: "sold",
        sold_amount: salePrice,
        sold_at: saleDate.toISOString(),
      } as any);

      toast.success("Vehicle marked as sold and sale invoice created");
      handleOpenChange(false);
      onComplete?.();
    } catch (error) {
      console.error("Sale wizard error:", error);
      toast.error("Failed to complete vehicle sale");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!vehicle) return null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Car className="h-5 w-5" />
            {step === 1 ? "Register Vehicle Sale" : "Record Payment"}
          </DialogTitle>
        </DialogHeader>

        {/* Step indicator */}
        <div className="flex items-center gap-2 mb-2">
          <div className={cn("flex items-center justify-center h-7 w-7 rounded-full text-xs font-medium",
            step >= 1 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
          )}>1</div>
          <div className="h-px flex-1 bg-border" />
          <div className={cn("flex items-center justify-center h-7 w-7 rounded-full text-xs font-medium",
            step >= 2 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
          )}>2</div>
        </div>

        {step === 1 && (
          <div className="space-y-4">
            {/* Vehicle info */}
            <div className="rounded-lg border bg-muted/50 p-3">
              <p className="text-sm font-medium">{vehicleName}</p>
              <p className="text-xs text-muted-foreground">{vehicle.license_plate}</p>
            </div>

            <div className="space-y-2">
              <Label>Sale Price *</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={salePrice || ""}
                onChange={(e) => setSalePrice(e.target.value ? parseFloat(e.target.value) : 0)}
                placeholder="Enter sale price"
              />
            </div>

            <div className="space-y-2">
              <Label>Sale Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start text-left font-normal">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(saleDate, "MMM d, yyyy")}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={saleDate}
                    onSelect={(date) => date && setSaleDate(date)}
                    className="pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-2">
              <Label>Buyer Name <span className="text-muted-foreground text-xs">(optional)</span></Label>
              <Input
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="Enter buyer name"
              />
            </div>

            <div className="space-y-2">
              <Label>Notes <span className="text-muted-foreground text-xs">(optional)</span></Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Additional notes about the sale"
                rows={2}
              />
            </div>

            <Button onClick={handleNext} className="w-full">
              Next: Payment Details
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            {/* Sale summary */}
            <div className="rounded-lg border bg-muted/50 p-3 space-y-1">
              <div className="flex justify-between text-sm">
                <span>{vehicleName}</span>
                <span className="font-medium">{formatCurrency(salePrice)}</span>
              </div>
              {buyerName && (
                <p className="text-xs text-muted-foreground">Buyer: {buyerName}</p>
              )}
            </div>

            <Separator />

            <div className="flex items-center justify-between">
              <Label htmlFor="register-payment">Register initial payment?</Label>
              <Switch
                id="register-payment"
                checked={registerPayment}
                onCheckedChange={setRegisterPayment}
              />
            </div>

            {registerPayment && (
              <>
                <div className="space-y-2">
                  <Label>Payment Type</Label>
                  <Select value={paymentType} onValueChange={(v) => {
                    setPaymentType(v as "full" | "partial");
                    if (v === "full") setPaymentAmount(salePrice);
                  }}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="full">Full Payment ({formatCurrency(salePrice)})</SelectItem>
                      <SelectItem value="partial">Partial Payment</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {paymentType === "partial" && (
                  <div className="space-y-2">
                    <Label>Payment Amount</Label>
                    <Input
                      type="number"
                      min="0"
                      max={salePrice}
                      step="0.01"
                      value={paymentAmount || ""}
                      onChange={(e) => setPaymentAmount(e.target.value ? parseFloat(e.target.value) : 0)}
                    />
                    {paymentAmount > 0 && paymentAmount < salePrice && (
                      <p className="text-xs text-muted-foreground">
                        Remaining balance: {formatCurrency(salePrice - paymentAmount)}
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <Label>Payment Method</Label>
                  <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cash">Cash</SelectItem>
                      <SelectItem value="card">Card</SelectItem>
                      <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep(1)} className="flex-1">
                Back
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="flex-1"
              >
                {isSubmitting ? (
                  "Processing..."
                ) : (
                  <>
                    <Check className="mr-2 h-4 w-4" />
                    Complete Sale
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
