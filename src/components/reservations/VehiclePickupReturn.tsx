import { useState, useEffect, useRef, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { StatusBadge } from "@/components/ui/status-badge";
import { Progress } from "@/components/ui/progress";
import {
  useReservationInspections,
  useCreateVehicleInspection,
  uploadInspectionPhoto,
  FuelLevel,
} from "@/hooks/use-vehicle-inspections";
import {
  useVehicleDamageReports,
  useCreateDamageReport,
} from "@/hooks/use-damage-reports";
import { useUpdateReservation, Reservation } from "@/hooks/use-reservations";
import { useUpdateVehicle, Vehicle } from "@/hooks/use-vehicles";
import { useContracts, useUpdateContract } from "@/hooks/use-contracts";
import { useCreateInvoice, useInvoices, useUpdateInvoice } from "@/hooks/use-invoices";
import { insertInvoiceItems, buildNotesFromItems } from "@/hooks/use-invoice-items";
import type { InvoiceItemLineType } from "@/hooks/use-invoice-items";
import { useBusinessSettings } from "@/hooks/use-settings";
import { parsePaymentSurcharges } from "@/components/settings/PaymentSettingsTab";
import { useTenant } from "@/contexts/TenantContext";
import { supabase } from "@/integrations/supabase/client";
import { VehicleDamageDiagram, DamageMarker, ExistingDamage } from "./VehicleDamageDiagram";
import { SignaturePad } from "@/components/contracts/SignaturePad";
import { PickupPaymentStep, PaymentFormData } from "./PickupPaymentStep";
import { ReturnPaymentStep, ReturnPaymentFormData } from "./ReturnPaymentStep";
import {
  Fuel,
  Gauge,
  Check,
  ArrowLeftRight,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Clock,
  ClipboardCheck,
  PenTool,
  Car,
  Armchair,
  CreditCard,
  Camera,
  Upload,
  X,
  Image,
  Mail,
  CheckCircle,
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { useCustomerExceptions } from "@/hooks/use-customer-exceptions";
import { resolveCustomerFuelCharge } from "@/lib/customer-exception-utils";
import { calculateTax, extractTaxFromInclusive } from "@/lib/pricing-utils";

export type InspectionType = "pickup" | "return";

interface VehiclePickupReturnProps {
  reservation: Reservation;
  vehicle: Vehicle;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  type: InspectionType;
}

const FUEL_LEVELS: { value: FuelLevel; label: string; icon: string }[] = [
  { value: "empty", label: "Empty", icon: "🔴" },
  { value: "two_eighths", label: "2/8", icon: "🔴" },
  { value: "three_eighths", label: "3/8", icon: "🟠" },
  { value: "half", label: "4/8", icon: "🟡" },
  { value: "five_eighths", label: "5/8", icon: "🟡" },
  { value: "six_eighths", label: "6/8", icon: "🟢" },
  { value: "seven_eighths", label: "7/8", icon: "🟢" },
  { value: "full", label: "Full", icon: "🟢" },
];

const FUEL_LEVEL_TO_EIGHTHS: Record<string, number> = {
  empty: 0,
  two_eighths: 2,
  quarter: 2,
  three_eighths: 3,
  half: 4,
  four_eighths: 4,
  five_eighths: 5,
  six_eighths: 6,
  three_quarters: 6,
  seven_eighths: 7,
  full: 8,
};

export function VehiclePickupReturn({
  reservation,
  vehicle,
  open,
  onOpenChange,
  type,
}: VehiclePickupReturnProps) {
  const { tenantId } = useTenant();
  const { data: inspections = [] } = useReservationInspections(reservation.id);
  const { data: existingDamages = [] } = useVehicleDamageReports(vehicle.id);
  const { data: contracts = [] } = useContracts();
  const { data: invoices = [] } = useInvoices();
  const createInspection = useCreateVehicleInspection();
  const createDamageReport = useCreateDamageReport();
  const updateReservation = useUpdateReservation();
  const updateVehicle = useUpdateVehicle();
  const updateContract = useUpdateContract();
  const createInvoice = useCreateInvoice();
  const updateInvoice = useUpdateInvoice();
  const { data: businessSettings = [] } = useBusinessSettings();

  // Find the contract for this reservation
  const contract = contracts.find((c) => c.reservation_id === reservation.id);
  
  // Find the rental invoice for this reservation
  const rentalInvoice = invoices.find(
    (inv) => inv.reservation_id === reservation.id && inv.invoice_type === "rental"
  );

  // Find pickup inspection for return comparison
  const pickupInspection = inspections.find(
    (i) => i.inspection_type === "pickup" || i.inspection_type === "check_out"
  );

  const isReturn = type === "return";
  
  // Determine if we need a payment step for return
  const remainingRentalBalance = rentalInvoice 
    ? Math.max(0, rentalInvoice.total_amount - (rentalInvoice.amount_paid || 0))
    : 0;
  const depositReceived = rentalInvoice?.deposit_received || 0;

  // Fuel price setting
  const fuelPricePerEighth = parseFloat(
    businessSettings.find((s) => s.key === "fuel_price_per_eighth")?.value || "0"
  );

  // Wizard step state - dynamic based on whether payment step is needed
  const [currentStep, setCurrentStep] = useState(1);
  const [damageMarkers, setDamageMarkers] = useState<DamageMarker[]>([]);
  const [inspectionPhotos, setInspectionPhotos] = useState<string[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Step 1: Inspection form
  const [form, setForm] = useState({
    mileage: vehicle.mileage || 0,
    fuel_level: "full" as FuelLevel,
    exterior_condition: "",
    interior_condition: "",
    notes: "",
    inspected_by: "",
  });

  // Customer exceptions for fuel
  const { data: customerExceptions = [] } = useCustomerExceptions(reservation.client_id);

  // Calculate fuel difference (after form state)
  const pickupFuelLevel = pickupInspection?.fuel_level || "full";
  const pickupEighths = FUEL_LEVEL_TO_EIGHTHS[pickupFuelLevel] ?? 8;
  const returnEighths = FUEL_LEVEL_TO_EIGHTHS[form.fuel_level] ?? 8;
  const fuelDifferenceEighths = Math.max(0, pickupEighths - returnEighths);
  const rawFuelCharge = isReturn ? fuelDifferenceEighths * fuelPricePerEighth : 0;

  // Apply fuel exception if exists
  const resolvedFuel = useMemo(
    () => resolveCustomerFuelCharge(customerExceptions, fuelDifferenceEighths, fuelPricePerEighth),
    [customerExceptions, fuelDifferenceEighths, fuelPricePerEighth]
  );
  const fuelCharge = isReturn ? resolvedFuel.charge : 0;

  const pickupFuelLabel = FUEL_LEVELS.find((l) => l.value === pickupFuelLevel)?.label || pickupFuelLevel;
  const returnFuelLabel = FUEL_LEVELS.find((l) => l.value === form.fuel_level)?.label || form.fuel_level;
  
  // Return always shows payment step so a Final Settlement is always generated (serves as receipt)
  const needsReturnPaymentStep = isReturn;

  // Pickup has 5 steps, Return has 4 or 5 steps (5 if payment needed)
  const PICKUP_STEPS = 5;
  const RETURN_STEPS = needsReturnPaymentStep ? 5 : 4;
  const TOTAL_STEPS = isReturn ? RETURN_STEPS : PICKUP_STEPS;

  // Step 3: Signature
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const [uploadingSignature, setUploadingSignature] = useState(false);

  // Step 4 (pickup only): Payment form
  const [paymentForm, setPaymentForm] = useState<PaymentFormData>({
    paymentReceived: false,
    paymentMethod: "",
    amountPaid: reservation.total_amount || 0,
    depositReceived: false,
    depositAmount: reservation.deposit_amount || 0,
  });

  // Return payment form
  const [returnPaymentForm, setReturnPaymentForm] = useState<ReturnPaymentFormData>({
    refundDeposit: true,
    depositRefundAmount: depositReceived,
    applyDepositToDamages: false,
    depositAppliedAmount: 0,
    collectRemainingRental: remainingRentalBalance > 0,
    remainingRentalAmount: remainingRentalBalance,
    collectDamagePayment: false,
    damagePaymentAmount: 0,
    applyDepositToFuel: false,
    depositAppliedToFuel: 0,
    collectFuelPayment: false,
    fuelPaymentAmount: 0,
    extraCharges: [],
    applyDepositToExtras: false,
    depositAppliedToExtras: 0,
    collectExtraPayment: false,
    extraPaymentAmount: 0,
    paymentMethod: "",
    totalCollected: remainingRentalBalance,
    totalRefunded: depositReceived,
  });

  // Update return payment form when damages or fuel change
  useEffect(() => {
    if (isReturn) {
      const totalDamageCost = damageMarkers.reduce((sum, d) => sum + (d.repair_cost || 0), 0);
      // Apply deposit to damages by default, but NOT to fuel — allows full deposit refund for credit card payments
      const dmgApplied = totalDamageCost > 0 && depositReceived > 0 ? Math.min(depositReceived, totalDamageCost) : 0;
      const remainingAfterDmg = Math.max(0, depositReceived - dmgApplied);
      setReturnPaymentForm(prev => ({
        ...prev,
        applyDepositToDamages: totalDamageCost > 0 && depositReceived > 0,
        depositAppliedAmount: dmgApplied,
        applyDepositToFuel: false,
        depositAppliedToFuel: 0,
        refundDeposit: remainingAfterDmg > 0,
        depositRefundAmount: remainingAfterDmg,
        collectDamagePayment: totalDamageCost > depositReceived,
        damagePaymentAmount: Math.max(0, totalDamageCost - depositReceived),
        collectFuelPayment: fuelCharge > 0,
        fuelPaymentAmount: fuelCharge,
      }));
    }
  }, [damageMarkers, isReturn, depositReceived, fuelCharge]);

  const unrepairedDamages = existingDamages.filter((d) => !d.repaired_at);
  const vehicleName = vehicle.car_models
    ? `${vehicle.car_models.brand} ${vehicle.car_models.model}`
    : "Vehicle";

  const handleSignatureCapture = async (dataUrl: string) => {
    setUploadingSignature(true);
    try {
      const response = await fetch(dataUrl);
      const blob = await response.blob();
      
      const fileName = `${reservation.id}/${Date.now()}-signature.png`;
      const { error: uploadError } = await supabase.storage
        .from("signatures")
        .upload(fileName, blob, { contentType: "image/png" });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from("signatures").getPublicUrl(fileName);
      setSignatureUrl(data.publicUrl);
      setShowSignaturePad(false);
      toast.success("Signature captured successfully");
    } catch (error) {
      console.error("Signature upload failed:", error);
      toast.error("Failed to save signature");
    } finally {
      setUploadingSignature(false);
    }
  };

  const handleInspectionPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingPhotos(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        const url = await uploadInspectionPhoto(file, reservation.id);
        uploadedUrls.push(url);
      }
      setInspectionPhotos(prev => [...prev, ...uploadedUrls]);
      toast.success(`${uploadedUrls.length} photo(s) uploaded`);
    } catch (error) {
      toast.error("Failed to upload photos");
    } finally {
      setUploadingPhotos(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  };

  const removeInspectionPhoto = (index: number) => {
    setInspectionPhotos(prev => prev.filter((_, i) => i !== index));
  };

  const validateStep1 = () => {
    if (!form.mileage) {
      toast.error("Please enter the mileage");
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (currentStep === 1 && !validateStep1()) return;
    setCurrentStep((prev) => Math.min(prev + 1, TOTAL_STEPS));
  };

  const handleBack = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      // 1. Create vehicle inspection record
      await createInspection.mutateAsync({
        reservation_id: reservation.id,
        vehicle_id: vehicle.id,
        inspection_type: type,
        mileage: form.mileage,
        fuel_level: form.fuel_level,
        exterior_condition: form.exterior_condition || null,
        interior_condition: form.interior_condition || null,
        photos: inspectionPhotos,
        notes: form.notes || null,
        inspected_by: form.inspected_by || null,
        inspected_at: new Date().toISOString(),
        signature_url: isReturn ? signatureUrl : null,
        signed_at: isReturn && signatureUrl ? new Date().toISOString() : null,
      });

      // 2. Create damage reports from markers
      for (const marker of damageMarkers) {
        await createDamageReport.mutateAsync({
          vehicle_id: vehicle.id,
          reservation_id: reservation.id,
          reported_at: new Date().toISOString(),
          damage_type: marker.damage_type,
          severity: marker.severity,
          location_on_vehicle: marker.location,
          description: marker.description || "",
          repair_cost: marker.repair_cost || null,
          repaired_at: null,
          images: marker.images || null,
          notes: null,
          marker_x: marker.location === "exterior" ? marker.x : null,
          marker_y: marker.location === "exterior" ? marker.y : null,
        });
      }

      // 3. Update contract with signature only for pickup (not return)
      if (signatureUrl && contract && !isReturn) {
        await updateContract.mutateAsync({
          id: contract.id,
          signature_url: signatureUrl,
          signed_at: new Date().toISOString(),
          start_mileage: form.mileage,
          fuel_level_start: form.fuel_level,
        });
      }

      // 4. Update reservation and vehicle status
      if (isReturn) {
        // Return: reservation -> completed, vehicle -> available (unless other active reservations exist)
        await updateReservation.mutateAsync({
          id: reservation.id,
          status: "completed",
          actual_return_date: new Date().toISOString(),
        });

        // Check if vehicle has other active/confirmed reservations overlapping today before resetting to available
        const now = new Date().toISOString();
        const { data: otherActiveRes } = await supabase
          .from("reservations")
          .select("id")
          .eq("vehicle_id", vehicle.id)
          .neq("id", reservation.id)
          .in("status", ["active", "confirmed"])
          .lte("start_date", now)
          .gte("end_date", now)
          .limit(1);

        const newVehicleStatus = (otherActiveRes && otherActiveRes.length > 0) ? "rented" : "available";
        await updateVehicle.mutateAsync({
          id: vehicle.id,
          status: newVehicleStatus,
          mileage: form.mileage,
        });

        // Update contract with return info
        if (contract) {
          await updateContract.mutateAsync({
            id: contract.id,
            end_mileage: form.mileage,
            fuel_level_end: form.fuel_level,
          });
        }

        // Handle return payments if needed
        if (needsReturnPaymentStep && rentalInvoice) {
          // Create Final Settlement invoice (consolidating remaining rental + charges)
          const returnTaxRate = parseFloat(businessSettings.find((s) => s.key === "tax_rate")?.value || "0");
          const returnRatesIncludeTax = businessSettings.find((s) => s.key === "rates_include_tax")?.value === "true";
          const totalDamageCost = damageMarkers.reduce((sum, d) => sum + (d.repair_cost || 0), 0);
          const totalExtraCharges = returnPaymentForm.extraCharges.reduce((sum, ec) => sum + (ec.amount || 0), 0);
          const depositAppliedToDamages = returnPaymentForm.applyDepositToDamages ? returnPaymentForm.depositAppliedAmount : 0;
          const depositAppliedToFuel = returnPaymentForm.applyDepositToFuel ? returnPaymentForm.depositAppliedToFuel : 0;
          const depositAppliedToExtras = returnPaymentForm.applyDepositToExtras ? returnPaymentForm.depositAppliedToExtras : 0;
          const totalDepositApplied = depositAppliedToDamages + depositAppliedToFuel + depositAppliedToExtras;
          const depositRefunded = returnPaymentForm.refundDeposit ? returnPaymentForm.depositRefundAmount : 0;
          const depositHeld = reservation.deposit_amount || 0;

          // Include remaining rental balance in settlement when customer pays at drop-off
          const hasRemainingRental = remainingRentalBalance > 0;
          const rentalAmountForSettlement = hasRemainingRental ? remainingRentalBalance : 0;

           const totalCharges = totalDamageCost + fuelCharge + totalExtraCharges;

              // Calculate return surcharge
              const returnSurcharges = parsePaymentSurcharges(businessSettings);
              const returnSurchargeConfig = returnPaymentForm.paymentMethod
                ? returnSurcharges[returnPaymentForm.paymentMethod] : null;
              const grossChargesForSurcharge = rentalAmountForSettlement + totalCharges;
              const returnSurchargeAmount = returnSurchargeConfig?.percentage
                ? Math.round(grossChargesForSurcharge * (returnSurchargeConfig.percentage / 100) * 100) / 100
                : 0;
              const returnSurchargeLabel = returnSurchargeConfig?.label || `${returnPaymentForm.paymentMethod} surcharge`;

        try {
              // Always create a Final Settlement (serves as receipt even when no extra charges)
              // Tax only applies to rental charges, NOT fuel/damage/fees/extras at return
              const totalChargesWithSurcharge = totalCharges + returnSurchargeAmount;
              
              // Only rental amount is taxable; fuel, damage, fees are non-taxable
              const taxableCharges = rentalAmountForSettlement;
              const nonTaxableCharges = totalChargesWithSurcharge; // fuel + damage + extra charges + surcharge

              // IMPORTANT: rentalAmountForSettlement comes from rentalInvoice.total_amount (which
              // already includes tax in BOTH exclusive and inclusive modes). So we must always use
              // inclusive extraction to avoid double-taxation.
              const taxCalcResult = returnTaxRate > 0 && taxableCharges > 0
                ? calculateTax(taxableCharges, returnTaxRate, true) // always inclusive — amount already has tax
                : calculateTax(taxableCharges, returnTaxRate, false); // no tax → doesn't matter

              // Compute grossTotal: rental (already incl tax) + non-taxable charges
              const grossTotal = taxableCharges + nonTaxableCharges;
              
              // Extract subtotal and tax for storage
              const settlementSubtotal = taxCalcResult.subtotal + nonTaxableCharges;
              const settlementTaxAmount = taxCalcResult.taxAmount;
              const netAmount = grossTotal - totalDepositApplied;
              const totalAmount = Math.max(0, netAmount);

              const totalPaymentReceived =
                (returnPaymentForm.collectRemainingRental ? returnPaymentForm.remainingRentalAmount : 0) +
                (returnPaymentForm.collectDamagePayment ? returnPaymentForm.damagePaymentAmount : 0) +
                (returnPaymentForm.collectFuelPayment ? returnPaymentForm.fuelPaymentAmount : 0) +
                (returnPaymentForm.collectExtraPayment ? returnPaymentForm.extraPaymentAmount : 0);

              const isFullySettled = totalDepositApplied >= grossTotal || 
                (totalAmount > 0 && totalPaymentReceived >= totalAmount) ||
                (totalAmount === 0);

              // Build detailed notes
              const zohoLineItems: string[] = [];
              if (hasRemainingRental) zohoLineItems.push(`Vehicle rental: ${rentalAmountForSettlement}`);
              if (totalDamageCost > 0) zohoLineItems.push(`Damage charges: ${totalDamageCost}`);
              if (fuelCharge > 0) zohoLineItems.push(`Fuel surcharge: ${fuelCharge}`);
              for (const ec of returnPaymentForm.extraCharges) {
                if (ec.amount > 0 && ec.description) {
                  zohoLineItems.push(`${ec.description}: ${ec.amount}`);
                }
              }
              if (returnSurchargeAmount > 0) zohoLineItems.push(`${returnSurchargeLabel}: ${returnSurchargeAmount}`);

              const noteLines: string[] = [];
              if (zohoLineItems.length > 0) noteLines.push(zohoLineItems.join("; "));
              noteLines.push("---");
              noteLines.push(`Final Settlement`);
              if (hasRemainingRental) {
                noteLines.push(`Vehicle rental (unpaid from original invoice ${rentalInvoice.invoice_number}): ${rentalAmountForSettlement}`);
              } else {
                // Rental was fully paid — reference it
                noteLines.push(`Vehicle rental (paid via ${rentalInvoice.invoice_number}): ${rentalInvoice.total_amount}`);
              }
              noteLines.push(`Deposit held: ${depositHeld}`);
              if (fuelCharge > 0) noteLines.push(`Fuel surcharge: ${fuelCharge} (${pickupFuelLabel} to ${returnFuelLabel}, ${fuelDifferenceEighths} x 1/8 tank)`);
              if (totalDamageCost > 0) noteLines.push(`Damage costs: ${totalDamageCost} (${damageMarkers.length} item(s))`);
              if (totalExtraCharges > 0) noteLines.push(`Extra charges total: ${totalExtraCharges}`);
              if (returnSurchargeAmount > 0) noteLines.push(`${returnSurchargeLabel}: ${returnSurchargeAmount}`);
              if (settlementTaxAmount > 0) noteLines.push(`Tax (${returnTaxRate}%${returnRatesIncludeTax ? " incl." : ""}): ${Math.round(settlementTaxAmount * 100) / 100}`);
              if (totalDepositApplied > 0) noteLines.push(`Deposit applied to charges: ${totalDepositApplied}`);
              if (depositRefunded > 0) noteLines.push(`Deposit refunded: ${depositRefunded} via ${returnPaymentForm.paymentMethod || "n/a"}`);
              if (totalAmount > 0 && totalPaymentReceived > 0) noteLines.push(`Amount collected from customer: ${totalPaymentReceived} via ${returnPaymentForm.paymentMethod || "n/a"}`);
              if (totalAmount > 0 && totalPaymentReceived < totalAmount) noteLines.push(`Amount still due from customer: ${totalAmount - totalPaymentReceived}`);
              if (totalAmount === 0 && !hasRemainingRental) noteLines.push(`No additional charges — rental fully settled.`);

              // Build structured invoice line items for the settlement
              const settlementLineItems: { description: string; quantity: number; unit_amount: number; total_amount: number; line_type: InvoiceItemLineType }[] = [];
              if (hasRemainingRental) {
                settlementLineItems.push({ description: `Vehicle rental (from ${rentalInvoice.invoice_number})`, quantity: 1, unit_amount: rentalAmountForSettlement, total_amount: rentalAmountForSettlement, line_type: "rental" });
              } else {
                // Always include rental reference line (amount = 0 since already paid via original invoice)
                settlementLineItems.push({ description: `Vehicle rental (paid via ${rentalInvoice.invoice_number})`, quantity: 1, unit_amount: 0, total_amount: 0, line_type: "rental" });
              }
              if (totalDamageCost > 0) settlementLineItems.push({ description: `Damage charges (${damageMarkers.length} item(s))`, quantity: 1, unit_amount: totalDamageCost, total_amount: totalDamageCost, line_type: "other" });
              if (fuelCharge > 0) settlementLineItems.push({ description: `Fuel surcharge`, quantity: 1, unit_amount: fuelCharge, total_amount: fuelCharge, line_type: "fee" });
              for (const ec of returnPaymentForm.extraCharges) {
                if (ec.amount > 0 && ec.description) {
                  settlementLineItems.push({ description: ec.description, quantity: 1, unit_amount: ec.amount, total_amount: ec.amount, line_type: "other" });
                }
              }
              if (returnSurchargeAmount > 0) {
                settlementLineItems.push({ description: returnSurchargeLabel, quantity: 1, unit_amount: returnSurchargeAmount, total_amount: returnSurchargeAmount, line_type: "fee" });
              }

              const settlementInvoice = await createInvoice.mutateAsync({
                reservation_id: reservation.id,
                client_id: reservation.client_id,
                subtotal: Math.round(settlementSubtotal * 100) / 100,
                tax_amount: Math.round(settlementTaxAmount * 100) / 100,
                discount_amount: 0,
                total_amount: totalAmount,
                amount_paid: totalPaymentReceived,
                payment_status: isFullySettled ? "paid" : totalPaymentReceived > 0 ? "partial" : "pending",
                due_date: undefined,
                paid_at: isFullySettled ? new Date().toISOString() : null,
                paid_date: isFullySettled ? new Date().toISOString().split("T")[0] : null,
                payment_method: returnPaymentForm.paymentMethod || null,
                notes: noteLines.join("\n"),
                invoice_type: "settlement",
                deposit_received: depositHeld,
                deposit_applied: totalDepositApplied,
              } as any);

              // Link settlement to original rental invoice
              if (settlementInvoice?.id) {
                await supabase
                  .from("invoices")
                  .update({ linked_rental_invoice_id: rentalInvoice.id } as any)
                  .eq("id", settlementInvoice.id);
              }

              // Insert structured line items
              if (tenantId && settlementInvoice?.id) {
                await insertInvoiceItems(settlementInvoice.id, tenantId, settlementLineItems);

                // Mark line items as paid when covered by deposit + payment
                try {
                  const { data: insertedItems } = await supabase
                    .from("invoice_items" as any)
                    .select("id, total_amount, line_type")
                    .eq("invoice_id", settlementInvoice.id)
                    .order("created_at", { ascending: true });

                  if (insertedItems && insertedItems.length > 0) {
                    const returnDate = new Date().toISOString().split("T")[0];
                    let depositRemaining = totalDepositApplied;
                    let paymentRemaining = totalPaymentReceived;

                    for (const item of insertedItems as any[]) {
                      const itemAmount = item.total_amount || 0;
                      if (itemAmount <= 0) continue; // Skip zero-amount reference lines
                      let coveredByDeposit = 0;
                      let coveredByPayment = 0;

                      if (depositRemaining > 0) {
                        coveredByDeposit = Math.min(depositRemaining, itemAmount);
                        depositRemaining -= coveredByDeposit;
                      }
                      const remaining = itemAmount - coveredByDeposit;
                      if (remaining > 0 && paymentRemaining > 0) {
                        coveredByPayment = Math.min(paymentRemaining, remaining);
                        paymentRemaining -= coveredByPayment;
                      }

                      const totalCovered = coveredByDeposit + coveredByPayment;
                      if (totalCovered >= itemAmount - 0.005) {
                        await supabase
                          .from("invoice_items" as any)
                          .update({ paid_at: returnDate } as any)
                          .eq("id", item.id);
                      }
                    }
                  }
                } catch (markErr) {
                  console.error("Failed to mark deposit-covered items as paid:", markErr);
                }
              }

              // Keep original rental invoice with its real payment status (not voided)
              // The settlement references this invoice via linked_rental_invoice_id
              if (hasRemainingRental) {
                // Determine actual payment status from payment_records
                const { data: rentalPayments } = await supabase
                  .from("payment_records")
                  .select("amount")
                  .eq("invoice_id", rentalInvoice.id);
                const totalPaidOnRental = rentalPayments?.reduce((s: number, p: any) => s + (p.amount || 0), 0) || rentalInvoice.amount_paid || 0;
                const rentalTotal = rentalInvoice.total_amount || 0;
                const rentalStatus = totalPaidOnRental >= rentalTotal - 0.005 ? "paid" : totalPaidOnRental > 0 ? "partial" : "pending";
                await updateInvoice.mutateAsync({
                  id: rentalInvoice.id,
                  payment_status: rentalStatus,
                  amount_paid: totalPaidOnRental,
                  ...(rentalStatus === "paid" ? { paid_date: new Date().toISOString().split("T")[0] } : {}),
                });
              }
            } catch (settlementErr) {
              console.error("Failed to create settlement invoice:", settlementErr);
              toast.error("Failed to create settlement invoice");
            }
        }
      } else {
        // Pickup: reservation -> active, vehicle -> rented
        await updateReservation.mutateAsync({
          id: reservation.id,
          status: "active",
          deposit_received: paymentForm.depositReceived,
          deposit_received_at: paymentForm.depositReceived ? new Date().toISOString() : null,
        });
        await updateVehicle.mutateAsync({
          id: vehicle.id,
          status: "rented",
          mileage: form.mileage,
        });

        // 5. Update or create rental invoice for pickup
        // Calculate surcharge if applicable
        const pickupSurcharges = parsePaymentSurcharges(businessSettings);
        const pickupSurchargeConfig = paymentForm.paymentReceived && paymentForm.paymentMethod
          ? pickupSurcharges[paymentForm.paymentMethod] : null;
        const pickupSurchargeAmount = pickupSurchargeConfig?.percentage
          ? Math.round((reservation.total_amount || 0) * (pickupSurchargeConfig.percentage / 100) * 100) / 100
          : 0;
        const pickupSurchargeLabel = pickupSurchargeConfig?.label || `${paymentForm.paymentMethod} surcharge`;
        const pickupTotalWithSurcharge = (reservation.total_amount || 0) + pickupSurchargeAmount;

        const computedPaymentStatus = (() => {
          if (!paymentForm.paymentReceived) return "pending" as const;
          const total = pickupTotalWithSurcharge;
          const paid = paymentForm.amountPaid || 0;
          if (paid <= 0) return "pending" as const;
          if (paid + 1e-9 >= total) return "paid" as const;
          return "partial" as const;
        })();

        const amountPaidValue = paymentForm.paymentReceived ? (paymentForm.amountPaid || 0) : 0;

        if (rentalInvoice) {
          // Update existing invoice: set invoice_date (activates the invoice) and payment info
          const todayDate = new Date().toISOString().split("T")[0];
          const updatePayload: any = {
            id: rentalInvoice.id,
            amount_paid: amountPaidValue,
            payment_status: computedPaymentStatus,
            paid_at: computedPaymentStatus === "paid" ? new Date().toISOString() : null,
            payment_method:
              computedPaymentStatus === "pending" ? null : paymentForm.paymentMethod || null,
            notes: paymentForm.depositReceived 
              ? `Deposit of ${paymentForm.depositAmount.toLocaleString()} received.` 
              : null,
            deposit_received: paymentForm.depositReceived ? paymentForm.depositAmount : 0,
            invoice_date: todayDate,
          };
          // Add surcharge to invoice total
          if (pickupSurchargeAmount > 0) {
            updatePayload.total_amount = pickupTotalWithSurcharge;
          }
          await updateInvoice.mutateAsync(updatePayload);

          // Create a payment_record for the pickup payment
          if (amountPaidValue > 0 && tenantId) {
            await supabase.from("payment_records" as any).insert({
              invoice_id: rentalInvoice.id,
              tenant_id: tenantId,
              amount: amountPaidValue,
              payment_date: new Date().toISOString().split("T")[0],
              payment_method: paymentForm.paymentMethod || null,
              notes: "Payment received at pickup",
            } as any);
          }

          // Insert surcharge line item
          if (pickupSurchargeAmount > 0 && tenantId) {
            await insertInvoiceItems(rentalInvoice.id, tenantId, [{
              description: pickupSurchargeLabel,
              quantity: 1,
              unit_amount: pickupSurchargeAmount,
              total_amount: pickupSurchargeAmount,
              line_type: "fee" as InvoiceItemLineType,
            }]);
          }
        } else {
          // Calculate proper subtotal/tax split for the fallback invoice
          const pickupTaxRate = parseFloat(businessSettings.find((s) => s.key === "tax_rate")?.value || "0");
          const pickupRatesIncludeTax = businessSettings.find((s) => s.key === "rates_include_tax")?.value === "true";
          const pickupTotal = pickupTotalWithSurcharge;
          // Surcharges (fees) are non-taxable — only the base rental amount is taxable
          // The rental total is already computed above; surcharge is a fee
          const pickupTaxableAmount = pickupTotal - pickupSurchargeAmount;
          const pickupTaxResult = calculateTax(pickupTaxableAmount, pickupTaxRate, pickupRatesIncludeTax);
          const pickupSubtotal = pickupTaxResult.subtotal + pickupSurchargeAmount;
          const pickupTaxAmount = pickupTaxResult.taxAmount;

          const newInvoice = await createInvoice.mutateAsync({
            reservation_id: reservation.id,
            client_id: reservation.client_id,
            subtotal: Math.round(pickupSubtotal * 100) / 100,
            tax_amount: Math.round(pickupTaxAmount * 100) / 100,
            discount_amount: 0,
            total_amount: pickupTotal,
            amount_paid: amountPaidValue,
            payment_status: computedPaymentStatus,
            due_date: undefined,
            paid_at: computedPaymentStatus === "paid" ? new Date().toISOString() : null,
            payment_method:
              computedPaymentStatus === "pending" ? null : paymentForm.paymentMethod || null,
            notes: paymentForm.depositReceived 
              ? `Deposit of ${paymentForm.depositAmount.toLocaleString()} received.` 
              : null,
            invoice_type: "rental",
            deposit_received: paymentForm.depositReceived ? paymentForm.depositAmount : 0,
            deposit_applied: 0,
            invoice_date: new Date().toISOString().split("T")[0],
          });

          // Create a payment_record for the pickup payment (new invoice)
          if (amountPaidValue > 0 && tenantId && newInvoice?.id) {
            await supabase.from("payment_records" as any).insert({
              invoice_id: newInvoice.id,
              tenant_id: tenantId,
              amount: amountPaidValue,
              payment_date: new Date().toISOString().split("T")[0],
              payment_method: paymentForm.paymentMethod || null,
              notes: "Payment received at pickup",
            } as any);
          }

          // Insert surcharge line item into the newly created invoice
          if (pickupSurchargeAmount > 0 && tenantId && newInvoice?.id) {
            await insertInvoiceItems(newInvoice.id, tenantId, [{
              description: pickupSurchargeLabel,
              quantity: 1,
              unit_amount: pickupSurchargeAmount,
              total_amount: pickupSurchargeAmount,
              line_type: "fee" as InvoiceItemLineType,
            }]);
          }
        }
      }

      toast.success(
        isReturn
          ? "Vehicle returned successfully."
          : "Vehicle pickup completed successfully. Invoice created."
      );
      setIsCompleted(true);
    } catch (error) {
      console.error("Inspection error:", error);
      toast.error("Failed to complete inspection");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendInspectionEmail = async () => {
    if (!reservation.clients?.email) return;
    setSendingEmail(true);
    try {
      await supabase.functions.invoke("send-inspection-email", {
        body: {
          reservationId: reservation.id,
          inspectionType: type,
          recipientEmail: reservation.clients.email,
        },
      });
      toast.success(`${isReturn ? "Return" : "Pickup"} confirmation email sent to customer`);
      onOpenChange(false);
    } catch (emailError) {
      console.error(`Failed to send ${type} email:`, emailError);
      toast.error("Failed to send email");
    } finally {
      setSendingEmail(false);
    }
  };

  const progressValue = (currentStep / TOTAL_STEPS) * 100;

  // Get step labels based on pickup vs return
  const getStepLabels = () => {
    if (isReturn) {
      if (needsReturnPaymentStep) {
        return ["Inspection", "Damage Report", "Client Signature", "Payment", "Confirmation"];
      }
      return ["Inspection", "Damage Report", "Client Signature", "Confirmation"];
    }
    return ["Inspection", "Damage Report", "Client Signature", "Payment", "Confirmation"];
  };

  const stepLabels = getStepLabels();

  // Determine which step index is for payment and confirmation
  const getPaymentStepIndex = () => {
    if (isReturn) {
      return needsReturnPaymentStep ? 4 : -1; // No payment step if not needed
    }
    return 4; // Pickup always has payment at step 4
  };

  const getConfirmationStepIndex = () => {
    if (isReturn) {
      return needsReturnPaymentStep ? 5 : 4;
    }
    return 5; // Pickup confirmation is always step 5
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowLeftRight className="h-5 w-5" />
            {isReturn ? "Vehicle Return" : "Vehicle Pickup"}: {vehicleName} (
            {vehicle.license_plate})
          </DialogTitle>
        </DialogHeader>

        {/* Progress indicator */}
        <div className="space-y-2">
          <div className="flex justify-between text-xs text-muted-foreground">
            {stepLabels.map((label, idx) => (
              <span key={idx} className={currentStep >= idx + 1 ? "text-primary font-medium" : ""}>
                {idx + 1}. {label}
              </span>
            ))}
          </div>
          <Progress value={progressValue} className="h-2" />
        </div>

        <ScrollArea className="max-h-[calc(90vh-180px)] pr-4">
          <div className="space-y-6 py-4">
            {/* STEP 1: Inspection Form */}
            {currentStep === 1 && (
              <>
                {/* Previous inspection comparison for return */}
                {isReturn && pickupInspection && (
                  <Card className="border-accent">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm flex items-center gap-2">
                        <Check className="h-4 w-4 text-accent" />
                        Pickup Condition (Reference)
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                        <div>
                          <span className="text-muted-foreground">Mileage:</span>
                          <span className="ml-2 font-medium">
                            {pickupInspection.mileage.toLocaleString()} km
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Fuel:</span>
                          <span className="ml-2 font-medium capitalize">
                            {pickupInspection.fuel_level.replace("_", " ")}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Date:</span>
                          <span className="ml-2 font-medium">
                            {format(
                              new Date(pickupInspection.inspected_at),
                              "MMM d, yyyy"
                            )}
                          </span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Inspection Form */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {/* Left Column */}
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label className="flex items-center gap-2">
                        <Gauge className="h-4 w-4" />
                        Mileage (km) *
                      </Label>
                      <Input
                        type="number"
                        value={form.mileage || ""}
                        onChange={(e) =>
                          setForm({ ...form, mileage: parseInt(e.target.value) || 0 })
                        }
                        placeholder="Current mileage"
                      />
                      {isReturn && pickupInspection && form.mileage > 0 && (
                        <p className="text-xs text-muted-foreground">
                          Distance traveled:{" "}
                          {(form.mileage - pickupInspection.mileage).toLocaleString()}{" "}
                          km
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label className="flex items-center gap-2">
                        <Fuel className="h-4 w-4" />
                        Fuel Level *
                      </Label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {FUEL_LEVELS.map((level) => (
                          <Button
                            key={level.value}
                            type="button"
                            variant={form.fuel_level === level.value ? "default" : "outline"}
                            size="sm"
                            onClick={() => setForm({ ...form, fuel_level: level.value })}
                            className="w-full"
                          >
                            <span className="mr-1">{level.icon}</span>
                            {level.label}
                          </Button>
                        ))}
                      </div>
                      {isReturn &&
                        pickupInspection &&
                        form.fuel_level !== pickupInspection.fuel_level && (
                          <div className="space-y-1">
                            <p className="text-xs text-warning">
                              ⚠️ Fuel level differs from pickup (
                              {pickupInspection.fuel_level.replace("_", " ")})
                            </p>
                            {resolvedFuel.exception && resolvedFuel.savings > 0 && (
                              <p className="text-xs text-green-600 dark:text-green-400">
                                🏷 {resolvedFuel.label} — Saving {resolvedFuel.savings > 0 ? `(${fuelDifferenceEighths - (fuelDifferenceEighths - resolvedFuel.toleranceApplied)}/${fuelDifferenceEighths} eighths waived)` : ""}
                              </p>
                            )}
                            {resolvedFuel.exception && resolvedFuel.charge === 0 && fuelDifferenceEighths > 0 && (
                              <p className="text-xs text-green-600 dark:text-green-400">
                                ✅ No fuel charge — {resolvedFuel.label}
                              </p>
                            )}
                          </div>
                        )}
                    </div>

                  </div>

                  {/* Right Column */}
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label>Inspected By</Label>
                      <Input
                        value={form.inspected_by}
                        onChange={(e) =>
                          setForm({ ...form, inspected_by: e.target.value })
                        }
                        placeholder="Staff name"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Notes</Label>
                      <Textarea
                        value={form.notes}
                        onChange={(e) => setForm({ ...form, notes: e.target.value })}
                        placeholder="Any additional notes about the vehicle condition..."
                        rows={3}
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* STEP 2: Interactive Damage Report */}
            {currentStep === 2 && (
              <div className="space-y-4">
                <VehicleDamageDiagram
                  markers={damageMarkers}
                  onMarkersChange={setDamageMarkers}
                  reservationId={reservation.id}
                  existingDamages={unrepairedDamages.map((d) => ({
                    id: d.id,
                    damage_type: d.damage_type,
                    severity: d.severity,
                    description: d.description,
                    location_on_vehicle: d.location_on_vehicle,
                    marker_x: d.marker_x,
                    marker_y: d.marker_y,
                    reported_at: d.reported_at,
                    images: d.images,
                  }))}
                />

                {/* Inspection Photos */}
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Camera className="h-4 w-4" />
                      {isReturn ? "Return" : "Pickup"} Inspection Photos ({inspectionPhotos.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-sm text-muted-foreground">
                      Upload photos of the vehicle condition during {isReturn ? "return" : "pickup"}. These will be attached to the inspection report.
                    </p>
                    
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={handleInspectionPhotoUpload}
                    />
                    
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={uploadingPhotos}
                    >
                      {uploadingPhotos ? (
                        <>Uploading...</>
                      ) : (
                        <>
                          <Upload className="mr-2 h-4 w-4" />
                          Upload Photos
                        </>
                      )}
                    </Button>

                    {inspectionPhotos.length > 0 && (
                      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                        {inspectionPhotos.map((url, index) => (
                          <div key={index} className="relative group">
                            <img
                              src={url}
                              alt={`Inspection photo ${index + 1}`}
                              className="w-full h-20 object-cover rounded-md border"
                            />
                            <button
                              type="button"
                              onClick={() => removeInspectionPhoto(index)}
                              className="absolute top-1 right-1 w-5 h-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}

            {/* STEP 3: Client Signature */}
            {currentStep === 3 && (
              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <ClipboardCheck className="h-4 w-4" />
                      Summary Before Signing
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-muted-foreground">Mileage:</span>
                        <span className="ml-2 font-medium">
                          {form.mileage.toLocaleString()} km
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Fuel Level:</span>
                        <span className="ml-2 font-medium capitalize">
                          {form.fuel_level.replace("_", " ")}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Exterior Damages:</span>
                        <span className="ml-2 font-medium">
                          {damageMarkers.filter(d => d.location === "exterior").length === 0 ? (
                            <span className="text-green-600">None</span>
                          ) : (
                            <span className="text-destructive">{damageMarkers.filter(d => d.location === "exterior").length}</span>
                          )}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Interior Damages:</span>
                        <span className="ml-2 font-medium">
                          {damageMarkers.filter(d => d.location === "interior").length === 0 ? (
                            <span className="text-green-600">None</span>
                          ) : (
                            <span className="text-destructive">{damageMarkers.filter(d => d.location === "interior").length}</span>
                          )}
                        </span>
                      </div>
                    </div>
                    {damageMarkers.filter(d => d.location === "exterior").length > 0 && (
                      <div className="mt-3 pt-3 border-t">
                        <p className="text-sm font-medium text-destructive mb-2 flex items-center gap-2">
                          <Car className="h-4 w-4" />
                          Exterior Damages:
                        </p>
                        <ul className="text-sm space-y-1">
                          {damageMarkers.filter(d => d.location === "exterior").map((d, idx) => (
                            <li key={d.id} className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded-full bg-destructive text-destructive-foreground text-xs flex items-center justify-center">
                                {idx + 1}
                              </span>
                              <span className="capitalize">
                                {d.damage_type.replace("_", " ")}
                              </span>
                              <StatusBadge variant={d.severity}>{d.severity}</StatusBadge>
                              {d.description && (
                                <span className="text-muted-foreground text-xs">- {d.description}</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {damageMarkers.filter(d => d.location === "interior").length > 0 && (
                      <div className="mt-3 pt-3 border-t">
                        <p className="text-sm font-medium text-destructive mb-2 flex items-center gap-2">
                          <Armchair className="h-4 w-4" />
                          Interior Damages:
                        </p>
                        <ul className="text-sm space-y-1">
                          {damageMarkers.filter(d => d.location === "interior").map((d, idx) => (
                            <li key={d.id} className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded-full bg-orange-500 text-white text-xs flex items-center justify-center">
                                {idx + 1}
                              </span>
                              <span className="capitalize">
                                {d.damage_type.replace("_", " ")}
                              </span>
                              <StatusBadge variant={d.severity}>{d.severity}</StatusBadge>
                              {d.description && (
                                <span className="text-muted-foreground text-xs">- {d.description}</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="border-primary">
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <PenTool className="h-4 w-4" />
                      Client Signature
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {signatureUrl ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-green-600">
                          <Check className="h-4 w-4" />
                          <span className="text-sm font-medium">Signature captured</span>
                        </div>
                        <div className="border rounded-lg p-2 bg-white">
                          <img
                            src={signatureUrl}
                            alt="Client signature"
                            className="max-h-20 mx-auto"
                          />
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSignatureUrl(null);
                            setShowSignaturePad(true);
                          }}
                        >
                          Re-capture Signature
                        </Button>
                      </div>
                    ) : (
                      <div className="text-center space-y-3">
                        <p className="text-sm text-muted-foreground">
                          Client can sign to confirm the vehicle condition and damage report
                        </p>
                        <Button onClick={() => setShowSignaturePad(true)}>
                          <PenTool className="mr-2 h-4 w-4" />
                          Capture Client Signature
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}

            {/* STEP 4: Payment (pickup OR return with payments) */}
            {currentStep === 4 && (
              <div className="space-y-4">
                {!isReturn ? (
                  <PickupPaymentStep
                    reservation={reservation}
                    form={paymentForm}
                    onChange={setPaymentForm}
                  />
                ) : needsReturnPaymentStep ? (
                  <ReturnPaymentStep
                    reservation={reservation}
                    rentalInvoice={rentalInvoice || null}
                    damageMarkers={damageMarkers}
                    depositReceived={depositReceived}
                    fuelCharge={fuelCharge}
                    fuelDifferenceEighths={fuelDifferenceEighths}
                    fuelPricePerEighth={fuelPricePerEighth}
                    pickupFuelLabel={pickupFuelLabel}
                    returnFuelLabel={returnFuelLabel}
                    fuelExceptionLabel={resolvedFuel.label}
                    originalFuelCharge={resolvedFuel.originalCharge}
                    form={returnPaymentForm}
                    onChange={setReturnPaymentForm}
                  />
                ) : null}
              </div>
            )}

            {/* STEP 5 (or 4 for return without payment): Confirmation */}
            {currentStep === TOTAL_STEPS && (
              <div className="space-y-4">
                {/* Success state after completion */}
                {isCompleted && (
                  <Card className="border-green-500 bg-green-50 dark:bg-green-950/20">
                    <CardContent className="pt-6">
                      <div className="flex flex-col items-center gap-3 text-center">
                        <CheckCircle className="h-10 w-10 text-green-600" />
                        <div>
                          <p className="text-lg font-semibold text-foreground">
                            {isReturn ? "Vehicle Return Completed" : "Vehicle Pickup Completed"}
                          </p>
                          <p className="text-sm text-muted-foreground mt-1">
                            All records have been saved successfully.
                          </p>
                        </div>
                        {reservation.clients?.email && (
                          <div className="flex flex-col items-center gap-2 mt-2 w-full max-w-sm">
                            <Button
                              onClick={handleSendInspectionEmail}
                              disabled={sendingEmail}
                              className="w-full"
                            >
                              <Mail className="mr-2 h-4 w-4" />
                              {sendingEmail
                                ? "Sending..."
                                : `Send ${isReturn ? "Return" : "Pickup"} Email to Client`}
                            </Button>
                            <p className="text-xs text-muted-foreground">
                              This will send the {isReturn ? "return inspection & settlement" : "pickup inspection"} documents to {reservation.clients.email}
                            </p>
                          </div>
                        )}
                        <Button
                          variant="outline"
                          onClick={() => onOpenChange(false)}
                          className="mt-2"
                        >
                          Close
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )}
                {!isCompleted && (<>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <ClipboardCheck className="h-4 w-4" />
                      Inspection Summary
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-muted-foreground">Mileage:</span>
                        <span className="ml-2 font-medium">
                          {form.mileage.toLocaleString()} km
                        </span>
                        {isReturn && pickupInspection && (
                          <span className="text-xs text-muted-foreground ml-2">
                            (+{(form.mileage - pickupInspection.mileage).toLocaleString()} km)
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="text-muted-foreground">Fuel Level:</span>
                        <span className="ml-2 font-medium capitalize">
                          {form.fuel_level.replace("_", " ")}
                        </span>
                      </div>
                      {form.inspected_by && (
                        <div>
                          <span className="text-muted-foreground">Inspected By:</span>
                          <span className="ml-2">{form.inspected_by}</span>
                        </div>
                      )}
                      {damageMarkers.length > 0 && (
                        <div>
                          <span className="text-muted-foreground">Damages:</span>
                          <span className="ml-2">{damageMarkers.length} reported</span>
                        </div>
                      )}
                    </div>
                    {form.notes && (
                      <div className="mt-3 text-sm">
                        <span className="text-muted-foreground">Notes:</span>
                        <p className="mt-1">{form.notes}</p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4" />
                      Damage Report Summary
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {damageMarkers.length === 0 ? (
                      <div className="flex items-center gap-2 text-sm text-green-600">
                        <Check className="h-4 w-4" />
                        No damage reported - Vehicle in excellent condition
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-sm font-medium text-destructive">
                          {damageMarkers.length} damage(s) to be recorded:
                        </p>
                        <ul className="text-sm space-y-1">
                          {damageMarkers.map((d, idx) => (
                            <li key={d.id} className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded-full bg-destructive text-destructive-foreground text-xs flex items-center justify-center">
                                {idx + 1}
                              </span>
                              <span className="capitalize">
                                {d.damage_type.replace("_", " ")}
                              </span>
                              <StatusBadge variant={d.severity}>{d.severity}</StatusBadge>
                              {d.repair_cost && d.repair_cost > 0 && (
                                <span className="text-muted-foreground text-xs">
                                  - ${d.repair_cost.toLocaleString()}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Signature Status */}
                <Card className={signatureUrl ? "border-green-500" : "border-muted"}>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <PenTool className="h-4 w-4" />
                      Signature Status
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {signatureUrl ? (
                      <div className="flex items-center gap-2 text-green-600">
                        <Check className="h-4 w-4" />
                        <span className="text-sm font-medium">Client signature captured</span>
                      </div>
                    ) : (
                      <div className="text-sm text-muted-foreground">
                        No signature captured (optional)
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Payment Summary */}
                {!isReturn && (
                  <Card className={paymentForm.paymentReceived ? "border-green-500" : "border-amber-500"}>
                    <CardHeader>
                      <CardTitle className="text-base flex items-center gap-2">
                        <CreditCard className="h-4 w-4" />
                        Payment Summary
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Rental Total:</span>
                          <span>${reservation.total_amount.toLocaleString()}</span>
                        </div>
                        {paymentForm.depositReceived && paymentForm.depositAmount > 0 && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Deposit:</span>
                            <span className="text-green-600">
                              ${paymentForm.depositAmount.toLocaleString()} ✓
                            </span>
                          </div>
                        )}
                        <div className="border-t pt-2 flex justify-between font-medium">
                          <span>Payment Status:</span>
                          <span className={paymentForm.paymentReceived ? "text-green-600" : "text-amber-600"}>
                            {paymentForm.paymentReceived ? "Paid" : "Pending"}
                          </span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Return Payment Summary */}
                {isReturn && needsReturnPaymentStep && (
                  <Card className="border-primary">
                    <CardHeader>
                      <CardTitle className="text-base flex items-center gap-2">
                        <CreditCard className="h-4 w-4" />
                        Payment Summary
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2 text-sm">
                        {returnPaymentForm.collectRemainingRental && returnPaymentForm.remainingRentalAmount > 0 && (
                          <div className="flex justify-between">
                            <span>Rental Balance Collected:</span>
                            <span className="text-green-600">${returnPaymentForm.remainingRentalAmount.toLocaleString()}</span>
                          </div>
                        )}
                        {returnPaymentForm.applyDepositToDamages && returnPaymentForm.depositAppliedAmount > 0 && (
                          <div className="flex justify-between">
                            <span>Deposit Applied to Damages:</span>
                            <span>${returnPaymentForm.depositAppliedAmount.toLocaleString()}</span>
                          </div>
                        )}
                        {returnPaymentForm.collectDamagePayment && returnPaymentForm.damagePaymentAmount > 0 && (
                          <div className="flex justify-between">
                            <span>Damage Payment Collected:</span>
                            <span className="text-green-600">${returnPaymentForm.damagePaymentAmount.toLocaleString()}</span>
                          </div>
                        )}
                        {returnPaymentForm.refundDeposit && returnPaymentForm.depositRefundAmount > 0 && (
                          <div className="flex justify-between">
                            <span>Deposit Refunded:</span>
                            <span className="text-destructive">-${returnPaymentForm.depositRefundAmount.toLocaleString()}</span>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )}
                </>)}

                {!isCompleted && (
                <Card className="border-muted">
                  <CardContent className="pt-4">
                    <div className="text-sm text-center space-y-1">
                      <p className="font-medium">
                        {isReturn
                          ? "Completing this return will:"
                          : "Completing this pickup will:"}
                      </p>
                      <ul className="text-muted-foreground">
                        <li>• Record the vehicle inspection</li>
                        {damageMarkers.length > 0 && (
                          <li>• Create {damageMarkers.length} damage report(s)</li>
                        )}
                        {signatureUrl && <li>• Save client signature to contract</li>}
                        {!isReturn && (
                          <li>
                            • <strong>Create rental invoice</strong>
                            {paymentForm.paymentReceived && " (marked as paid)"}
                          </li>
                        )}
                        {!isReturn && paymentForm.depositReceived && (
                          <li>• Record deposit of ${paymentForm.depositAmount.toLocaleString()}</li>
                        )}
                        {isReturn && damageMarkers.length > 0 && (
                          <li>• <strong>Create damage invoice</strong></li>
                        )}
                        <li>
                          • Update reservation status to{" "}
                          <strong>{isReturn ? "Completed" : "Active"}</strong>
                        </li>
                        <li>
                          • Set vehicle status to{" "}
                          <strong>{isReturn ? "Available" : "Rented"}</strong>
                        </li>
                      </ul>
                    </div>
                  </CardContent>
                </Card>
                )}
              </div>
            )}
          </div>
        </ScrollArea>

        {!isCompleted && (
          <>
            <Separator />

            {/* Navigation Buttons */}
            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <div className="flex gap-2">
                {currentStep > 1 && (
                  <Button variant="outline" onClick={handleBack}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                  </Button>
                )}
                {currentStep < TOTAL_STEPS ? (
                  <Button onClick={handleNext}>
                    Next
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    onClick={handleSubmit}
                    disabled={isSubmitting}
                  >
                    {isSubmitting
                      ? "Saving..."
                      : isReturn
                      ? "Complete Return"
                      : "Complete Pickup"}
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </DialogContent>

      {/* Signature Pad Dialog */}
      <SignaturePad
        open={showSignaturePad}
        onOpenChange={setShowSignaturePad}
        onSignatureCapture={handleSignatureCapture}
      />
    </Dialog>
  );
}
