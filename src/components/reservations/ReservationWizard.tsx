import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { WizardSteps } from "./wizard/WizardSteps";
import { ReservationDetailsStep } from "./wizard/ReservationDetailsStep";
import { ExtrasSelectionStep } from "./wizard/ExtrasSelectionStep";
import { ContractPreviewStep } from "./wizard/ContractPreviewStep";
import { ConfirmationStep } from "./wizard/ConfirmationStep";
import { WizardState, initialWizardState } from "./wizard/types";
import { useCreateReservation } from "@/hooks/use-reservations";
import { useCustomerExceptions } from "@/hooks/use-customer-exceptions";
import { resolveCustomerPrice } from "@/lib/customer-exception-utils";
import { useCreateContract } from "@/hooks/use-contracts";
import { useAddReservationExtra, useRentalExtras } from "@/hooks/use-rental-extras";
import { useCreateInvoice } from "@/hooks/use-invoices";
import { insertInvoiceItems, buildNotesFromItems } from "@/hooks/use-invoice-items";
import { useCreateClientAttachment } from "@/hooks/use-client-attachments";
import type { InvoiceItemLineType } from "@/hooks/use-invoice-items";
import { useVehicles } from "@/hooks/use-vehicles";
import { useCarModels } from "@/hooks/use-car-models";
import { useLocations } from "@/hooks/use-locations";
import { useClients } from "@/hooks/use-clients";
import { useActiveSeasons, getSeasonMultiplier, useBusinessSettings } from "@/hooks/use-settings";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { addDays } from "date-fns";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { calculateTieredPricing, calculateRentalDays, calculateTax } from "@/lib/pricing-utils";
import { combineDateAndTime } from "@/lib/date-time-utils";

import type { Quote } from "@/hooks/use-quotes";

interface ReservationWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prefillFromQuote?: Quote | null;
}

const WIZARD_STEPS = [
  { label: "Details" },
  { label: "Add-ons" },
  { label: "Contract" },
  { label: "Confirm" },
];

export function ReservationWizard({ open, onOpenChange, prefillFromQuote }: ReservationWizardProps) {
  const [state, setState] = useState<WizardState>(initialWizardState);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { tenantId } = useTenant();

  const createReservation = useCreateReservation();
  const createContract = useCreateContract();
  const addReservationExtra = useAddReservationExtra();
  const createInvoice = useCreateInvoice();
  const createAttachment = useCreateClientAttachment();

  const { data: vehicles = [] } = useVehicles({ includePlaceholder: true });
  const { data: carModels = [] } = useCarModels();
  const { data: locations = [] } = useLocations();
  const { data: clients = [] } = useClients();
  const { data: seasons = [] } = useActiveSeasons();
  const { data: settings = [] } = useBusinessSettings();
  const { data: customerExceptions = [] } = useCustomerExceptions(state.client_id || undefined);
  const { data: rentalExtras = [] } = useRentalExtras();

  const handleClose = () => {
    setState(initialWizardState);
    onOpenChange(false);
  };

  // Prefill from a quote when the wizard opens
  useEffect(() => {
    if (!open || !prefillFromQuote) return;
    const q = prefillFromQuote;
    const startDate = q.rental_start_date ? new Date(q.rental_start_date) : undefined;
    const endDate = q.rental_end_date ? new Date(q.rental_end_date) : undefined;
    const toTime = (d?: Date) =>
      d ? `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` : "10:00";

    const mappedExtras = Array.isArray(q.extras)
      ? q.extras.map((e: any) => ({
          extra_id: e.extra_id,
          name: e.name,
          quantity: e.quantity ?? 1,
          unit_price: e.unit_price ?? 0,
          total_price: e.total_price ?? 0,
          is_daily: !!e.is_daily,
        }))
      : [];

    const discounts = q.discount_amount && q.discount_amount > 0
      ? [{ enabled: true, type: "fixed" as const, value: q.discount_amount, target: "entire_reservation", label: "Quote discount" }]
      : [];

    setState({
      ...initialWizardState,
      client_id: q.client_id || "",
      vehicle_id: q.vehicle_id || "",
      start_date: startDate,
      end_date: endDate,
      pickup_time: toTime(startDate),
      return_time: toTime(endDate),
      pickup_location_id: q.pickup_location || "",
      return_location_id: q.dropoff_location || "",
      notes: q.notes || "",
      selectedExtras: mappedExtras,
      discounts,
    });
  }, [open, prefillFromQuote]);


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

  const calculateDiscountAmount = (rentalSubtotal: number, pickupFee: number, dropoffFee: number) => {
    const extrasTotal = state.selectedExtras.reduce((sum, e) => sum + e.total_price, 0);
    return (state.discounts || []).reduce((total, discount) => {
      if (!discount.enabled || discount.value <= 0) return total;

      let applicableAmount = 0;
      if (discount.target === "entire_reservation") applicableAmount = rentalSubtotal + pickupFee + dropoffFee + extrasTotal;
      else if (discount.target === "rental") applicableAmount = rentalSubtotal;
      else if (discount.target === "pickup") applicableAmount = pickupFee;
      else if (discount.target === "dropoff") applicableAmount = dropoffFee;
      else if (discount.target === "delivery") applicableAmount = pickupFee + dropoffFee;
      else if (discount.target === "both") applicableAmount = rentalSubtotal + pickupFee + dropoffFee;
      else {
        const extra = state.selectedExtras.find((e) => e.extra_id === discount.target);
        applicableAmount = extra?.total_price || 0;
      }

      if (discount.type === "percentage") {
        return total + Math.min(applicableAmount, applicableAmount * (discount.value / 100));
      }
      return total + Math.min(applicableAmount, discount.value);
    }, 0);
  };

  const calculateTotals = () => {
    const model = getVehicleModel(state.vehicle_id);
    const baseRate = model?.daily_rate || 0;
    const gracePeriodHours = parseFloat(settings.find((s) => s.key === "grace_period_hours")?.value || "0");
    const startDateTime = state.start_date ? combineDateAndTime(state.start_date, state.pickup_time) : null;
    const endDateTime = state.end_date ? combineDateAndTime(state.end_date, state.return_time) : null;
    const rentalDays = startDateTime && endDateTime
      ? calculateRentalDays(startDateTime, endDateTime, gracePeriodHours)
      : 0;

    // Calculate rental subtotal with tiered pricing and seasonal adjustments
    const tiered = calculateTieredPricing(rentalDays, {
      dailyRate: baseRate,
      weeklyDiscountPct: model?.weekly_discount_percentage,
      monthlyDiscountPct: model?.monthly_discount_percentage,
    });

    // Apply seasonal multipliers on top of tiered pricing
    let seasonalAdjustment = 0;
    if (state.start_date && state.end_date && rentalDays > 0) {
      let totalMultiplier = 0;
      for (let i = 0; i < rentalDays; i++) {
        const currentDate = addDays(state.start_date, i);
        totalMultiplier += getSeasonMultiplier(seasons, currentDate);
      }
      const avgMultiplier = totalMultiplier / rentalDays;
      if (avgMultiplier !== 1) {
        seasonalAdjustment = tiered.rentalTotal * (avgMultiplier - 1);
      }
    }

    const rentalSubtotal = tiered.rentalTotal + seasonalAdjustment;
    
    const { pickupFee, dropoffFee } = getLocationFees();
    const extrasTotal = state.selectedExtras.reduce((sum, e) => sum + e.total_price, 0);
    
    // Calculate discount
    const discountAmount = calculateDiscountAmount(rentalSubtotal, pickupFee, dropoffFee);
    
    // Get tax rate from settings
    const taxRate = parseFloat(settings.find((s) => s.key === "tax_rate")?.value || "0");
    const ratesIncludeTax = settings.find((s) => s.key === "rates_include_tax")?.value === "true";
    
    // Coupon discount must be included before tax calculation (consistent with client checkout)
    const couponDiscountAmount = state.appliedCoupon?.valid ? (state.appliedCoupon.discount_amount || 0) : 0;
    const subtotalBeforeDiscount = rentalSubtotal + pickupFee + dropoffFee + extrasTotal;
    const totalDiscount = discountAmount + couponDiscountAmount;
    const subtotal = subtotalBeforeDiscount - totalDiscount;
    
    // Tax only applies to taxable items (rental + extras), NOT fees
    const taxableAmount = Math.max(0, rentalSubtotal + extrasTotal - totalDiscount);
    const nonTaxableAmount = pickupFee + dropoffFee;
    const taxResult = calculateTax(taxableAmount, taxRate, ratesIncludeTax);
    const taxAmount = taxResult.taxAmount;
    const grandTotal = ratesIncludeTax
      ? taxableAmount + nonTaxableAmount
      : taxResult.total + nonTaxableAmount;

    return { 
      dailyRate: baseRate, 
      rentalDays, 
      rentalSubtotal, 
      pickupFee, 
      dropoffFee, 
      extrasTotal, 
      discountAmount,
      couponDiscountAmount,
      subtotalBeforeDiscount,
      subtotal,
      taxRate,
      taxAmount,
      taxResult,
      grandTotal 
    };
  };

  const canProceedStep1 = () => {
    return (
      state.client_id &&
      state.vehicle_id &&
      state.start_date &&
      state.end_date
    );
  };

  const canProceedStep2 = () => {
    return true; // Extras are optional
  };

  const canProceedStep3 = () => {
    return true; // Admin creates, client signs via email
  };

  const handleNext = () => {
    if (state.currentStep < 4) {
      setState((prev) => ({ ...prev, currentStep: (prev.currentStep + 1) as 1 | 2 | 3 | 4 }));
    }
  };

  const handleBack = () => {
    if (state.currentStep > 1) {
      setState((prev) => ({ ...prev, currentStep: (prev.currentStep - 1) as 1 | 2 | 3 | 4 }));
    }
  };

  const handleCreateReservationAndContract = async () => {
    setIsSubmitting(true);
    try {
      const { dailyRate, grandTotal, pickupFee, dropoffFee, subtotal, subtotalBeforeDiscount, taxRate, taxAmount, taxResult, discountAmount, couponDiscountAmount } = calculateTotals();

      const totalDiscount = discountAmount + couponDiscountAmount;

      // Get deposit settings
      const depositEnabled = settings.find((s) => s.key === "deposit_enabled")?.value === "true";
      const depositAmountSetting = depositEnabled 
        ? parseFloat(settings.find((s) => s.key === "deposit_amount")?.value || "0") 
        : null;

      const startDateTime = combineDateAndTime(state.start_date!, state.pickup_time);
      const endDateTime = combineDateAndTime(state.end_date!, state.return_time);

      // 1. Create reservation with coupon info
      const reservation = await createReservation.mutateAsync({
        vehicle_id: state.vehicle_id,
        client_id: state.client_id,
        pickup_location_id: state.pickup_location_id || null,
        return_location_id: state.return_location_id || null,
        start_date: startDateTime.toISOString(),
        end_date: endDateTime.toISOString(),
        actual_return_date: null,
        status: settings.find((s) => s.key === "downpayment_enabled")?.value === "true" ? "pending" : "confirmed",
        daily_rate: dailyRate,
        total_amount: grandTotal,
        subtotal_before_discount: subtotalBeforeDiscount,
        coupon_id: state.appliedCoupon?.valid ? state.appliedCoupon.coupon_id : null,
        coupon_code: state.appliedCoupon?.valid ? state.appliedCoupon.coupon_code : null,
        coupon_discount_amount: couponDiscountAmount > 0 ? couponDiscountAmount : null,
        deposit_amount: depositAmountSetting,
        deposit_received: false,
        deposit_received_at: null,
        notes: state.notes || null,
        local_address: state.local_address || null,
        communication_preference: state.communication_preference || "email",
        pickup_location_details: state.pickup_location_details || null,
        return_location_details: state.return_location_details || null,
        has_separate_biller: state.has_separate_biller,
        biller_name: state.has_separate_biller ? state.biller_name || null : null,
        biller_email: state.has_separate_biller ? state.biller_email || null : null,
        biller_address: state.has_separate_biller ? state.biller_address || null : null,
        billing_organisation_id: state.billing_organisation_id || null,
        viewed_at: new Date().toISOString(),
      });

      // Save DOB to reservation and update client if needed
      if (state.date_of_birth) {
        await supabase.from("reservations").update({ date_of_birth: state.date_of_birth }).eq("id", reservation.id);
        
        // Update client DOB if not already set
        const client = clients.find(c => c.id === state.client_id);
        if (client && !client.date_of_birth) {
          await supabase.from("clients").update({ date_of_birth: state.date_of_birth }).eq("id", client.id);
        }
      }

      // 2. Increment coupon usage if applied
      if (state.appliedCoupon?.valid && state.appliedCoupon.coupon_id) {
        try {
          await supabase.functions.invoke("validate-coupon", {
            body: {
              action: "increment",
              coupon_id: state.appliedCoupon.coupon_id,
            },
          });
        } catch (err) {
          console.warn("Failed to increment coupon usage:", err);
        }
      }

      // 3. Add selected extras with exception snapshots
      for (const extra of state.selectedExtras) {
        // Resolve exception for this extra
        const rentalExtra = rentalExtras.find(re => re.id === extra.extra_id);
        const normalUnitPrice = rentalExtra
          ? (rentalExtra.daily_rate > 0 ? rentalExtra.daily_rate : (rentalExtra.flat_fee || 0))
          : extra.unit_price;
        const resolved = resolveCustomerPrice(customerExceptions, extra.extra_id, normalUnitPrice);
        const hasException = resolved.exception !== null;

        await addReservationExtra.mutateAsync({
          reservation_id: reservation.id,
          rental_extra_id: extra.extra_id,
          quantity: extra.quantity,
          unit_price: extra.unit_price,
          total_price: extra.total_price,
          original_price: hasException ? normalUnitPrice : null,
          applied_price: hasException ? resolved.price : null,
          exception_type: hasException ? resolved.exception!.exception_type : null,
          exception_id: hasException ? resolved.exception!.id : null,
          savings_amount: hasException ? resolved.savings : null,
        } as any);
      }

      // 4. Create contract (signature will be collected later)
      const contract = await createContract.mutateAsync({
        reservation_id: reservation.id,
        signed_at: null,
        signature_url: null,
        signed_document_url: null,
        document_locked_at: new Date().toISOString(), // Lock the document immediately
        pickup_document_url: null,
        return_document_url: null,
        terms_accepted: false,
        insurance_type: null,
        start_mileage: null,
        end_mileage: null,
        fuel_level_start: null,
        fuel_level_end: null,
        additional_drivers: null,
        notes: null,
      });

      // 5. Create invoice automatically
      const activeDiscounts = (state.discounts || []).filter(d => d.enabled && d.value > 0);
      const discountLabels: string[] = [];
      if (activeDiscounts.length > 0) {
        discountLabels.push(
          ...activeDiscounts.map(d => 
            `${d.type === "percentage" ? `${d.value}%` : `$${d.value}`} off ${d.target}${d.label ? ` - ${d.label}` : ""}`
          )
        );
      }
      if (state.appliedCoupon?.valid) {
        discountLabels.push(`Coupon ${state.appliedCoupon.coupon_code}: ${state.appliedCoupon.discount_label}`);
      }
      const discountLabel = discountLabels.length > 0 ? discountLabels.join("; ") : null;
      
      // For the invoice subtotal, use the pre-tax amount from calculateTax
      const preTaxPreDiscount = Math.round((taxResult.subtotal + discountAmount + couponDiscountAmount) * 100) / 100;

      // Build invoice line items
      const invoiceLineItems: { description: string; quantity: number; unit_amount: number; total_amount: number; line_type: InvoiceItemLineType }[] = [];
      
      // Rental line item
      const { rentalDays, rentalSubtotal: rentalSubAmt, pickupFee: pFee, dropoffFee: dFee } = calculateTotals();
      invoiceLineItems.push({
        description: `Vehicle Rental (${rentalDays} day${rentalDays !== 1 ? "s" : ""})`,
        quantity: rentalDays,
        unit_amount: dailyRate,
        total_amount: rentalSubAmt,
        line_type: "rental",
      });

      // Extras
      for (const extra of state.selectedExtras) {
        const rentalExtra = rentalExtras.find(re => re.id === extra.extra_id);
        invoiceLineItems.push({
          description: rentalExtra?.name || "Extra",
          quantity: extra.quantity,
          unit_amount: extra.unit_price,
          total_amount: extra.total_price,
          line_type: "extra",
        });
      }

      // Pickup/dropoff fees
      if (pFee > 0) {
        const loc = locations.find(l => l.id === state.pickup_location_id);
        invoiceLineItems.push({ description: `Pickup Fee${loc ? ` (${loc.name})` : ""}`, quantity: 1, unit_amount: pFee, total_amount: pFee, line_type: "fee" });
      }
      if (dFee > 0) {
        const loc = locations.find(l => l.id === state.return_location_id);
        invoiceLineItems.push({ description: `Drop-off Fee${loc ? ` (${loc.name})` : ""}`, quantity: 1, unit_amount: dFee, total_amount: dFee, line_type: "fee" });
      }

      // Build notes backup from line items + discount labels
      const lineItemNotes = buildNotesFromItems(invoiceLineItems);
      const combinedNotes = [lineItemNotes, discountLabel].filter(Boolean).join("\n");

      const invoice = await createInvoice.mutateAsync({
        reservation_id: reservation.id,
        client_id: state.client_id,
        subtotal: preTaxPreDiscount,
        tax_amount: taxAmount,
        discount_amount: totalDiscount > 0 ? totalDiscount : null,
        total_amount: grandTotal,
        amount_paid: 0,
        payment_status: "pending",
        due_date: undefined,
        paid_at: null,
        payment_method: null,
        notes: combinedNotes || null,
        invoice_type: "rental",
        deposit_received: null,
        deposit_applied: null,
      });

      // 6. Insert invoice line items
      if (tenantId && invoice?.id) {
        await insertInvoiceItems(invoice.id, tenantId, invoiceLineItems);
      }

      // 7. Upload pending attachments to client record (non-blocking)
      if (state.pendingAttachments.length > 0) {
        try {
          for (const att of state.pendingAttachments) {
            const storagePath = `${state.client_id}/${Date.now()}-${att.file.name}`;
            const { error: uploadError } = await supabase.storage
              .from("client-attachments")
              .upload(storagePath, att.file, {
                upsert: false,
                contentType: att.file.type || "application/octet-stream",
              });
            if (uploadError) {
              console.error("Attachment upload error:", uploadError);
              continue;
            }
            await createAttachment.mutateAsync({
              client_id: state.client_id,
              file_name: att.file.name,
              file_path: storagePath,
              file_type: att.file.type,
              file_size: att.file.size,
              category: att.category,
            });
          }
        } catch (attErr) {
          console.warn("Some attachments failed to upload:", attErr);
          toast.warning("Some attachments could not be uploaded");
        }
      }

      setState((prev) => ({
        ...prev,
        currentStep: 4,
        reservationId: reservation.id,
        contractId: contract.id,
        reservationNumber: reservation.reservation_number,
        contractNumber: contract.contract_number,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoice_number,
      }));

      toast.success("Reservation, contract, and invoice created successfully!");
    } catch (error: any) {
      console.error("Failed to create reservation:", error);
      toast.error(error.message || "Failed to create reservation");
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStepContent = () => {
    switch (state.currentStep) {
      case 1:
        return <ReservationDetailsStep state={state} setState={setState} />;
      case 2:
        return <ExtrasSelectionStep state={state} setState={setState} />;
      case 3:
        return <ContractPreviewStep state={state} setState={setState} />;
      case 4:
        return <ConfirmationStep state={state} setState={setState} />;
      default:
        return null;
    }
  };

  const renderFooter = () => {
    return (
      <div className="flex justify-between pt-4 border-t">
        <Button variant="outline" onClick={handleClose}>
          {state.currentStep === 4 ? "Close" : "Cancel"}
        </Button>
        
        <div className="flex gap-2">
          {state.currentStep > 1 && state.currentStep < 4 && (
            <Button variant="outline" onClick={handleBack}>
              Back
            </Button>
          )}
          
          {state.currentStep === 1 && (
            <Button onClick={handleNext} disabled={!canProceedStep1()}>
              Next: Add-ons
            </Button>
          )}
          
          {state.currentStep === 2 && (
            <Button onClick={handleNext} disabled={!canProceedStep2()}>
              Next: Contract
            </Button>
          )}
          
          {state.currentStep === 3 && (
            <Button
              onClick={handleCreateReservationAndContract}
              disabled={!canProceedStep3() || isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                "Create Reservation & Contract"
              )}
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New Reservation</DialogTitle>
        </DialogHeader>

        <WizardSteps currentStep={state.currentStep} steps={WIZARD_STEPS} />

        <div className="min-h-[400px]">{renderStepContent()}</div>

        {renderFooter()}
      </DialogContent>
    </Dialog>
  );
}
