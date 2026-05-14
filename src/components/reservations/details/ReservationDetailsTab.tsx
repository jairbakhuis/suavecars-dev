import { useState, useMemo } from "react";
import { format } from "date-fns";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { FileText, RefreshCw, CheckCircle2 } from "lucide-react";
import { formatReservationDateTime, combineDateAndTime } from "@/lib/date-time-utils";
import { TimeSelect } from "@/components/booking/TimeSelect";
import { calculateRentalDays, calculateTax, extractTaxFromInclusive, calculateReservationPricing } from "@/lib/pricing-utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { Reservation, ReservationStatus, useUpdateReservation, useReservations } from "@/hooks/use-reservations";
import { useRiskScores, useDismissRiskFlag } from "@/hooks/use-risk-score";
import { RiskBadge } from "@/components/reservations/RiskBadge";
import { useAuth } from "@/hooks/use-auth";
import { openWhatsApp } from "@/lib/whatsapp-utils";
import { useVehicles } from "@/hooks/use-vehicles";
import { useLocations } from "@/hooks/use-locations";
import {
  useRentalExtras,
  useReservationExtras,
  useAddReservationExtra,
  useUpdateReservationExtra,
  useRemoveReservationExtra,
  RentalExtra,
} from "@/hooks/use-rental-extras";
import {
  Calendar as CalendarIcon,
  Building2,
  Car,
  DollarSign,
  Edit2,
  Fuel,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Percent,
  Plus,
  Save,
  Tag,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useInvoices, useUpdateInvoice } from "@/hooks/use-invoices";
import { replaceInvoiceItems, type InvoiceItemInput } from "@/hooks/use-invoice-items";
import { useTenant } from "@/contexts/TenantContext";
import { supabase } from "@/integrations/supabase/client";
import { useBusinessSettings, useActiveSeasons } from "@/hooks/use-settings";
import { calculateAge } from "@/lib/age-utils";

interface ReservationDetailsTabProps {
  reservation: Reservation;
  onUpdate: () => void;
}

const STATUS_OPTIONS: { value: ReservationStatus; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "active", label: "Active" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

export function ReservationDetailsTab({ reservation, onUpdate }: ReservationDetailsTabProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isAddingExtra, setIsAddingExtra] = useState(false);
  const [selectedExtraId, setSelectedExtraId] = useState("");
  const [extraQuantity, setExtraQuantity] = useState(1);
  const [keepPricing, setKeepPricing] = useState(true);
  const [isEditingDiscount, setIsEditingDiscount] = useState(false);
  const [isSavingDiscount, setIsSavingDiscount] = useState(false);
  const [discountRows, setDiscountRows] = useState<Array<{
    type: "percentage" | "fixed";
    value: number;
    target: string;
    label: string;
  }>>([]);
  const [showDiscountConfirm, setShowDiscountConfirm] = useState(false);
  const [pendingDiscountAmount, setPendingDiscountAmount] = useState(0);
  const [pendingDiscountLabel, setPendingDiscountLabel] = useState<string | null>(null);
  const [changesSummary, setChangesSummary] = useState<{ label: string; from: string; to: string }[]>([]);
  const [showChangesSummary, setShowChangesSummary] = useState(false);
  const [sendingUpdateEmail, setSendingUpdateEmail] = useState(false);

  // Extract UTC hours/minutes as "HH:MM" from a stored reservation date
  const extractTimeFromDate = (dateStr: string) => {
    const d = new Date(dateStr);
    const h = String(d.getUTCHours()).padStart(2, "0");
    const m = String(d.getUTCMinutes()).padStart(2, "0");
    return `${h}:${m}`;
  };

  const [editData, setEditData] = useState({
    start_date: new Date(reservation.start_date),
    end_date: new Date(reservation.end_date),
    start_time: extractTimeFromDate(reservation.start_date),
    end_time: extractTimeFromDate(reservation.end_date),
    status: reservation.status,
    vehicle_id: reservation.vehicle_id,
    pickup_location_id: reservation.pickup_location_id || "",
    return_location_id: reservation.return_location_id || "",
    notes: reservation.notes || "",
    local_address: (reservation as any).local_address || "",
    communication_preference: reservation.communication_preference || "email",
  });

  const { data: vehicles = [] } = useVehicles({ includePlaceholder: true });
  const { data: locations = [] } = useLocations();
  const { data: allReservations = [] } = useReservations();
  const { data: rentalExtras = [] } = useRentalExtras();
  const { data: reservationExtras = [], refetch: refetchExtras } = useReservationExtras(reservation.id);
  const { data: invoices = [] } = useInvoices();
  const { data: settings = [] } = useBusinessSettings();
  const { data: seasons = [] } = useActiveSeasons();
  const updateReservation = useUpdateReservation();
  const updateInvoice = useUpdateInvoice();
  const addExtra = useAddReservationExtra();
  const updateExtra = useUpdateReservationExtra();
  const removeExtra = useRemoveReservationExtra();
  const { user } = useAuth();
  const { tenantId } = useTenant();
  const riskScores = useRiskScores(allReservations);
  const dismissRisk = useDismissRiskFlag();
  const riskScore = riskScores.get(reservation.id);

  // Find the rental invoice for this reservation
  const rentalInvoice = invoices.find(
    (inv) => inv.reservation_id === reservation.id && inv.invoice_type === "rental"
  );

  const vehicle = reservation.vehicles;
  const carModel = vehicle?.car_models;

  const startDate = new Date(reservation.start_date);
  const endDate = new Date(reservation.end_date);
  const gracePeriodHours = parseFloat(settings.find(s => s.key === "grace_period_hours")?.value || "0");

  const pickupFee = reservation.pickup_location?.pickup_fee || 0;
  const dropoffFee = reservation.return_location?.dropoff_fee || 0;
  const extrasTotal = reservationExtras.reduce((sum, re) => sum + re.total_price, 0);
  const currentDiscountAmount = rentalInvoice?.discount_amount || 0;
  const currentDiscountLabel = rentalInvoice?.notes || "";
  const taxRate = parseFloat(settings.find((s) => s.key === "tax_rate")?.value || "0");
  const ratesIncludeTax = settings.find((s) => s.key === "rates_include_tax")?.value === "true";

  const pricingBreakdown = calculateReservationPricing({
    startDate,
    endDate,
    gracePeriodHours,
    dailyRate: reservation.daily_rate,
    weeklyDiscountPct: carModel?.weekly_discount_percentage,
    monthlyDiscountPct: carModel?.monthly_discount_percentage,
    pickupFee,
    dropoffFee,
    extrasTotal,
    discountAmount: currentDiscountAmount,
    taxRate,
    ratesIncludeTax,
    seasons,
  });
  const rentalDays = pricingBreakdown.rentalDays;
  const subtotalBeforeDiscount = pricingBreakdown.subtotalBeforeDiscount;
  const taxAmount = pricingBreakdown.taxAmount;
  const grandTotal = pricingBreakdown.total;
  const baseRentalCost = pricingBreakdown.rentalSubtotal;

  // Compute affected documents list for post-save dialogs
  const affectedDocuments = useMemo(() => {
    const docs: { icon: "check" | "file" | "sync"; text: string }[] = [];
    docs.push({ icon: "check", text: `Reservation ${reservation.reservation_number} updated` });
    if (rentalInvoice) {
      docs.push({ icon: "file", text: `Invoice ${rentalInvoice.invoice_number} recalculated` });
      if (rentalInvoice.zoho_sync_status === "synced") {
        docs.push({ icon: "sync", text: "Zoho Books sync queued" });
      }
    }
    docs.push({ icon: "file", text: "PDFs will reflect new totals" });
    return docs;
  }, [reservation.reservation_number, rentalInvoice]);

  // Available extras (not already added)
  const addedExtraIds = reservationExtras.map((re) => re.rental_extra_id);
  const availableExtras = rentalExtras.filter((re) => !addedExtraIds.includes(re.id));

  const calculateExtraPrice = (extra: RentalExtra, qty: number) => {
    const dailyTotal = extra.daily_rate * rentalDays * qty;
    const flatTotal = (extra.flat_fee || 0) * qty;
    return dailyTotal + flatTotal;
  };

  const handleStartEdit = () => {
    setEditData({
      start_date: new Date(reservation.start_date),
      end_date: new Date(reservation.end_date),
      start_time: extractTimeFromDate(reservation.start_date),
      end_time: extractTimeFromDate(reservation.end_date),
      status: reservation.status,
      vehicle_id: reservation.vehicle_id,
      pickup_location_id: reservation.pickup_location_id || "",
      return_location_id: reservation.return_location_id || "",
      notes: reservation.notes || "",
      local_address: (reservation as any).local_address || "",
      communication_preference: reservation.communication_preference || "email",
    });
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
  };

  /**
   * Rebuild the rental invoice's `invoice_items` rows so PDFs and detail screens
   * always reflect the latest reservation reality (dates, daily rate, fees, extras).
   * Pass an explicit "snapshot" of the values to use — defaults read from current state.
   */
  const rebuildRentalInvoiceLineItems = async (snapshot?: {
    rentalDays?: number;
    dailyRate?: number;
    rentalSubtotal?: number;
    pickupFee?: number;
    pickupLocationName?: string | null;
    dropoffFee?: number;
    dropoffLocationName?: string | null;
    extras?: { name: string; quantity: number; unit_price: number; total_price: number }[];
  }) => {
    if (!rentalInvoice || !tenantId) return;

    const days = snapshot?.rentalDays ?? rentalDays;
    const rate = snapshot?.dailyRate ?? reservation.daily_rate;
    const rentalAmt =
      snapshot?.rentalSubtotal !== undefined
        ? snapshot.rentalSubtotal
        : days * rate;
    const pFee = snapshot?.pickupFee ?? pickupFee;
    const dFee = snapshot?.dropoffFee ?? dropoffFee;
    const pName =
      snapshot?.pickupLocationName !== undefined
        ? snapshot.pickupLocationName
        : reservation.pickup_location?.name || null;
    const dName =
      snapshot?.dropoffLocationName !== undefined
        ? snapshot.dropoffLocationName
        : reservation.return_location?.name || null;
    const extrasList =
      snapshot?.extras ??
      reservationExtras.map((re) => ({
        name: re.rental_extras?.name || "Extra",
        quantity: re.quantity,
        unit_price: re.unit_price,
        total_price: re.total_price,
      }));

    const items: InvoiceItemInput[] = [];
    items.push({
      description: `Vehicle Rental (${days} day${days !== 1 ? "s" : ""})`,
      quantity: days,
      unit_amount: rate,
      total_amount: Math.round(rentalAmt * 100) / 100,
      line_type: "rental",
    });
    for (const ex of extrasList) {
      items.push({
        description: ex.name,
        quantity: ex.quantity,
        unit_amount: ex.unit_price,
        total_amount: Math.round(ex.total_price * 100) / 100,
        line_type: "extra",
      });
    }
    if (pFee > 0) {
      items.push({
        description: `Pickup Fee${pName ? ` (${pName})` : ""}`,
        quantity: 1,
        unit_amount: pFee,
        total_amount: pFee,
        line_type: "fee",
      });
    }
    if (dFee > 0) {
      items.push({
        description: `Drop-off Fee${dName ? ` (${dName})` : ""}`,
        quantity: 1,
        unit_amount: dFee,
        total_amount: dFee,
        line_type: "fee",
      });
    }

    await replaceInvoiceItems(rentalInvoice.id, tenantId, items);
  };

  const handleSave = async () => {
    const effectiveStartDate = combineDateAndTime(editData.start_date, editData.start_time);
    const effectiveEndDate = combineDateAndTime(editData.end_date, editData.end_time);
    const editRentalDays = calculateRentalDays(effectiveStartDate, effectiveEndDate, gracePeriodHours);
    
    // Get daily rate from selected vehicle (or keep original if swapping vehicle)
    const selectedVehicle = vehicles.find(v => v.id === editData.vehicle_id);
    const vehicleChanged = editData.vehicle_id !== reservation.vehicle_id;
    const dailyRate = (vehicleChanged && keepPricing)
      ? reservation.daily_rate
      : (selectedVehicle?.car_models?.daily_rate || reservation.daily_rate);
    
    // Recalculate extras based on new dates
    const newExtrasTotal = reservationExtras.reduce((sum, re) => {
      const extra = rentalExtras.find(e => e.id === re.rental_extra_id);
      if (extra) {
        return sum + calculateExtraPriceForDays(extra, re.quantity, editRentalDays);
      }
      return sum + re.total_price;
    }, 0);
    
    // Get location fees
    const newPickupLocation = locations.find(l => l.id === editData.pickup_location_id);
    const newReturnLocation = locations.find(l => l.id === editData.return_location_id);
    const newPickupFee = newPickupLocation?.pickup_fee || 0;
    const newDropoffFee = newReturnLocation?.dropoff_fee || 0;
    
    // If only vehicle changed and keepPricing is on, preserve original total
    const datesChanged = effectiveStartDate.getTime() !== new Date(reservation.start_date).getTime()
      || effectiveEndDate.getTime() !== new Date(reservation.end_date).getTime();
    // Use tiered pricing for recalculation
    const { calculateTieredPricing } = await import("@/lib/pricing-utils");
    const selectedModel = selectedVehicle?.car_models;
    const tiered = calculateTieredPricing(editRentalDays, {
      dailyRate,
      weeklyDiscountPct: selectedModel?.weekly_discount_percentage,
      monthlyDiscountPct: selectedModel?.monthly_discount_percentage,
    });
    const newSubtotalBeforeDiscount = tiered.rentalTotal + newPickupFee + newDropoffFee + newExtrasTotal;
    
    // Recalculate discount if it was percentage-based (so it scales with new dates/amounts)
    let recalculatedDiscount = currentDiscountAmount;
    if (currentDiscountAmount > 0 && currentDiscountLabel && (datesChanged || vehicleChanged)) {
      const entries = currentDiscountLabel.split(";").map(s => s.trim()).filter(Boolean);
      recalculatedDiscount = entries.reduce((total, entry) => {
        const percentMatch = entry.match(/^(\d+(?:\.\d+)?)% off (.+)$/);
        const fixedMatch = entry.match(/^\$(\d+(?:\.\d+)?) off (.+)$/);
        const m = percentMatch ?? fixedMatch;
        if (!m) return total;
        const rest = m[2];
        const dashIdx = rest.indexOf(" - ");
        const rawTargetToken = (dashIdx >= 0 ? rest.slice(0, dashIdx) : rest).trim();
        const target =
          parseTargetToken(rawTargetToken) ??
          parseTargetToken(rawTargetToken.split(/\s+/)[0]) ??
          "rental";

        if (percentMatch) {
          const pct = parseFloat(percentMatch[1]);
          let applicableAmount = 0;
          if (target === "entire_reservation") {
            applicableAmount = tiered.rentalTotal + newPickupFee + newDropoffFee + newExtrasTotal;
          } else if (target === "rental") applicableAmount = tiered.rentalTotal;
          else if (target === "delivery") applicableAmount = newPickupFee + newDropoffFee;
          else if (target === "both") applicableAmount = tiered.rentalTotal + newPickupFee + newDropoffFee;
          else {
            const extra = reservationExtras.find((e) => e.rental_extra_id === target);
            if (extra) {
              const extraDef = rentalExtras.find(re => re.id === target);
              applicableAmount = extraDef ? calculateExtraPriceForDays(extraDef, extra.quantity, editRentalDays) : extra.total_price;
            }
          }
          return total + Math.min(applicableAmount, applicableAmount * (pct / 100));
        }
        // Fixed amount — applies as-is regardless of target.
        return total + parseFloat(fixedMatch![1]);
      }, 0);
      recalculatedDiscount = Math.round(recalculatedDiscount * 100) / 100;
    }

    // Calculate tax-inclusive total (consistent with Checkout and Wizard creation flows)
    const newTaxResult = calculateTax(newSubtotalBeforeDiscount - recalculatedDiscount, taxRate, ratesIncludeTax);
    const newGrandTotal = newTaxResult.total;
    
    const totalAmount = (vehicleChanged && keepPricing && !datesChanged)
      ? reservation.total_amount
      : newGrandTotal;

    try {
      await updateReservation.mutateAsync({
        id: reservation.id,
        start_date: effectiveStartDate.toISOString(),
        end_date: effectiveEndDate.toISOString(),
        status: editData.status,
        vehicle_id: editData.vehicle_id,
        pickup_location_id: editData.pickup_location_id || null,
        return_location_id: editData.return_location_id || null,
        notes: editData.notes || null,
        local_address: editData.local_address || null,
        communication_preference: editData.communication_preference,
        daily_rate: dailyRate,
        total_amount: totalAmount,
        subtotal_before_discount: newSubtotalBeforeDiscount,
        coupon_discount_amount: recalculatedDiscount > 0 ? recalculatedDiscount : (reservation as any).coupon_discount_amount,
        modification_count: ((reservation as any).modification_count || 0) + 1,
      });
      
      // Update extras prices if dates changed
      if (editRentalDays !== rentalDays) {
        for (const resExtra of reservationExtras) {
          const extra = rentalExtras.find(e => e.id === resExtra.rental_extra_id);
          if (extra) {
            const newTotalPrice = calculateExtraPriceForDays(extra, resExtra.quantity, editRentalDays);
            if (Math.abs(newTotalPrice - resExtra.total_price) > 0.01) {
              await updateExtra.mutateAsync({
                id: resExtra.id,
                reservationId: reservation.id,
                total_price: Math.round(newTotalPrice * 100) / 100,
              });
            }
          }
        }
      }

      // Sync rental invoice totals with updated reservation
      if (rentalInvoice && !(vehicleChanged && keepPricing && !datesChanged)) {
        const handleSaveInvoiceUpdate: any = {
          id: rentalInvoice.id,
          subtotal: newSubtotalBeforeDiscount,
          discount_amount: recalculatedDiscount > 0 ? recalculatedDiscount : null,
          tax_amount: newTaxResult.taxAmount,
          total_amount: newGrandTotal,
        };
        if (rentalInvoice.zoho_sync_status === "synced") {
          handleSaveInvoiceUpdate.zoho_sync_status = "pending";
        }
        await updateInvoice.mutateAsync(handleSaveInvoiceUpdate);

        // Rebuild line items so PDFs/details reflect the new dates, fees and extras
        const refreshedExtras = reservationExtras.map((re) => {
          const extraDef = rentalExtras.find((e) => e.id === re.rental_extra_id);
          const newTotal = extraDef
            ? calculateExtraPriceForDays(extraDef, re.quantity, editRentalDays)
            : re.total_price;
          const newUnit = extraDef
            ? extraDef.daily_rate * editRentalDays + (extraDef.flat_fee || 0)
            : re.unit_price;
          return {
            name: re.rental_extras?.name || extraDef?.name || "Extra",
            quantity: re.quantity,
            unit_price: newUnit,
            total_price: Math.round(newTotal * 100) / 100,
          };
        });
        await rebuildRentalInvoiceLineItems({
          rentalDays: editRentalDays,
          dailyRate,
          rentalSubtotal: tiered.rentalTotal,
          pickupFee: newPickupFee,
          pickupLocationName: newPickupLocation?.name || null,
          dropoffFee: newDropoffFee,
          dropoffLocationName: newReturnLocation?.name || null,
          extras: refreshedExtras,
        });
      }

      // Build changes summary
      const changes: { label: string; from: string; to: string }[] = [];
      const fmtDate = (d: string | Date) => formatReservationDateTime(typeof d === "string" ? new Date(d) : d, "PPP 'at' HH:mm");
      const fmtCurr = (n: number) => `$${n.toFixed(2)}`;

      if (effectiveStartDate.getTime() !== new Date(reservation.start_date).getTime()) {
        changes.push({ label: "Pickup Date", from: fmtDate(reservation.start_date), to: fmtDate(effectiveStartDate) });
      }
      if (effectiveEndDate.getTime() !== new Date(reservation.end_date).getTime()) {
        changes.push({ label: "Return Date", from: fmtDate(reservation.end_date), to: fmtDate(effectiveEndDate) });
      }
      if (editData.status !== reservation.status) {
        changes.push({ label: "Status", from: reservation.status, to: editData.status });
      }
      if (vehicleChanged) {
        const oldV = vehicles.find(v => v.id === reservation.vehicle_id);
        const oldLabel = oldV ? `${oldV.car_models?.brand} ${oldV.car_models?.model} (${oldV.license_plate})` : reservation.vehicle_id;
        const newLabel = selectedVehicle ? `${selectedModel?.brand} ${selectedModel?.model} (${selectedVehicle.license_plate})` : editData.vehicle_id;
        changes.push({ label: "Vehicle", from: oldLabel, to: newLabel });
      }
      if (dailyRate !== reservation.daily_rate) {
        changes.push({ label: "Daily Rate", from: fmtCurr(reservation.daily_rate), to: fmtCurr(dailyRate) });
      }
      if (totalAmount !== reservation.total_amount) {
        changes.push({ label: "Total Amount", from: fmtCurr(reservation.total_amount), to: fmtCurr(totalAmount) });
      }
      if ((editData.pickup_location_id || "") !== (reservation.pickup_location_id || "")) {
        const oldLoc = locations.find(l => l.id === reservation.pickup_location_id)?.name || "None";
        const newLoc = locations.find(l => l.id === editData.pickup_location_id)?.name || "None";
        changes.push({ label: "Pickup Location", from: oldLoc, to: newLoc });
      }
      if ((editData.return_location_id || "") !== (reservation.return_location_id || "")) {
        const oldLoc = locations.find(l => l.id === reservation.return_location_id)?.name || "None";
        const newLoc = locations.find(l => l.id === editData.return_location_id)?.name || "None";
        changes.push({ label: "Return Location", from: oldLoc, to: newLoc });
      }
      if ((editData.notes || "") !== (reservation.notes || "")) {
        changes.push({ label: "Notes", from: reservation.notes || "(empty)", to: editData.notes || "(empty)" });
      }
      if ((editData.local_address || "") !== ((reservation as any).local_address || "")) {
        changes.push({ label: "Local Address", from: (reservation as any).local_address || "(empty)", to: editData.local_address || "(empty)" });
      }

      if (editData.status === "cancelled" && reservation.status !== "cancelled") {
        try {
          await supabase.functions.invoke("send-reservation-email", {
            body: { reservationId: reservation.id, emailType: "cancellation" },
          });
          toast.success("Reservation cancelled and cancellation email sent");
        } catch {
          toast.success("Reservation cancelled (email could not be sent)");
        }
      } else if (changes.length > 0) {
        // Show changes summary dialog
        setChangesSummary(changes);
        setShowChangesSummary(true);
      } else {
        toast.success("Reservation updated successfully");
      }
      
      setIsEditing(false);
      onUpdate();
    } catch (error) {
      console.error("Error updating reservation:", error);
      toast.error("Failed to update reservation");
    }
  };

  const calculateExtraPriceForDays = (extra: RentalExtra, qty: number, days: number) => {
    const dailyTotal = extra.daily_rate * days * qty;
    const flatTotal = (extra.flat_fee || 0) * qty;
    return dailyTotal + flatTotal;
  };

  const syncInvoiceAfterExtrasChange = async (newSubtotalBeforeDiscount: number) => {
    if (!rentalInvoice) return;
    const newSubtotalAfterDiscount = newSubtotalBeforeDiscount - currentDiscountAmount;
    const newTaxResult = calculateTax(newSubtotalAfterDiscount, taxRate, ratesIncludeTax);
    const newGrandTotal = newTaxResult.total;
    const invoiceUpdate: any = {
      id: rentalInvoice.id,
      subtotal: newSubtotalBeforeDiscount,
      discount_amount: currentDiscountAmount > 0 ? currentDiscountAmount : null,
      tax_amount: newTaxResult.taxAmount,
      total_amount: newGrandTotal,
    };
    if (rentalInvoice.zoho_sync_status === "synced") {
      invoiceUpdate.zoho_sync_status = "pending";
    }
    await updateInvoice.mutateAsync(invoiceUpdate);
    // Rebuild line items from current reservation state
    await rebuildRentalInvoiceLineItems();
  };

  const handleAddExtra = async () => {
    const selectedExtra = rentalExtras.find((e) => e.id === selectedExtraId);
    if (!selectedExtra) return;

    const totalPrice = calculateExtraPrice(selectedExtra, extraQuantity);
    const unitPrice = selectedExtra.daily_rate * rentalDays + (selectedExtra.flat_fee || 0);

    try {
      await addExtra.mutateAsync({
        reservation_id: reservation.id,
        rental_extra_id: selectedExtraId,
        quantity: extraQuantity,
        unit_price: unitPrice,
        total_price: totalPrice,
      });

      // Recalculate totals
      const newExtrasTotal = extrasTotal + totalPrice;
      const newSubBeforeDiscount = baseRentalCost + pickupFee + dropoffFee + newExtrasTotal;
      const newSubAfterDiscount = newSubBeforeDiscount - currentDiscountAmount;
      const newTaxResult = calculateTax(newSubAfterDiscount, taxRate, ratesIncludeTax);
      const newTotal = newTaxResult.total;

      await updateReservation.mutateAsync({
        id: reservation.id,
        total_amount: newTotal,
        subtotal_before_discount: newSubBeforeDiscount,
      });

      // Sync invoice
      await syncInvoiceAfterExtrasChange(newSubBeforeDiscount);

      // Show changes summary
      const fmtCurr = (n: number) => `$${n.toFixed(2)}`;
      setChangesSummary([
        { label: "Extra Added", from: "—", to: `${selectedExtra.name} (×${extraQuantity})` },
        { label: "Total Amount", from: fmtCurr(reservation.total_amount), to: fmtCurr(newTotal) },
      ]);
      setShowChangesSummary(true);

      setIsAddingExtra(false);
      setSelectedExtraId("");
      setExtraQuantity(1);
      refetchExtras();
      onUpdate();
    } catch (error) {
      console.error("Error adding extra:", error);
      toast.error("Failed to add extra");
    }
  };

  const handleRemoveExtra = async (extraId: string, totalPrice: number) => {
    try {
      const removedExtra = reservationExtras.find(re => re.id === extraId);
      const removedName = removedExtra?.rental_extras?.name || "Extra";

      await removeExtra.mutateAsync({
        id: extraId,
        reservationId: reservation.id,
      });

      // Recalculate totals
      const newExtrasTotal = extrasTotal - totalPrice;
      const newSubBeforeDiscount = baseRentalCost + pickupFee + dropoffFee + newExtrasTotal;
      const newSubAfterDiscount = newSubBeforeDiscount - currentDiscountAmount;
      const newTaxResult = calculateTax(newSubAfterDiscount, taxRate, ratesIncludeTax);
      const newTotal = newTaxResult.total;

      await updateReservation.mutateAsync({
        id: reservation.id,
        total_amount: newTotal,
        subtotal_before_discount: newSubBeforeDiscount,
      });

      // Sync invoice
      await syncInvoiceAfterExtrasChange(newSubBeforeDiscount);

      // Show changes summary
      const fmtCurr = (n: number) => `$${n.toFixed(2)}`;
      setChangesSummary([
        { label: "Extra Removed", from: removedName, to: "—" },
        { label: "Total Amount", from: fmtCurr(reservation.total_amount), to: fmtCurr(newTotal) },
      ]);
      setShowChangesSummary(true);

      refetchExtras();
      onUpdate();
    } catch (error) {
      console.error("Error removing extra:", error);
      toast.error("Failed to remove extra");
    }
  };

  // Map a discount-row target key to a human-friendly token used in the persisted label string.
  const formatTarget = (target: string): string => {
    if (target === "entire_reservation") return "entire reservation";
    if (target === "rental") return "rental";
    if (target === "delivery") return "delivery";
    if (target === "both") return "rental & delivery";
    const extra = rentalExtras.find((e) => e.id === target);
    return extra?.name ?? target;
  };

  // Reverse-map a friendly token (from a stored label) back to the canonical target key.
  // Returns null if the token doesn't match any known target — caller treats the entry as
  // a freeform label rather than poisoning `target` with arbitrary text.
  const parseTargetToken = (token: string): string | null => {
    const t = token.trim().toLowerCase();
    if (t === "entire reservation") return "entire_reservation";
    if (t === "rental") return "rental";
    if (t === "delivery") return "delivery";
    if (t === "rental & delivery" || t === "both") return "both";
    const extra = rentalExtras.find((e) => e.name?.toLowerCase() === t);
    return extra ? extra.id : null;
  };

  const handleStartEditDiscount = () => {
    // Parse existing discount from invoice notes
    const hasDiscount = currentDiscountAmount > 0;
    if (hasDiscount && currentDiscountLabel) {
      // Try to parse semicolon-separated discount entries.
      // Format: "<value> off <target token>[ - <freeform label>]"
      // Target tokens are matched against the known set so freeform labels
      // (which may themselves contain "off X") cannot poison the target.
      const entries = currentDiscountLabel.split(";").map(s => s.trim()).filter(Boolean);
      const parsed = entries.map(entry => {
        const percentMatch = entry.match(/^(\d+(?:\.\d+)?)% off (.+)$/);
        const fixedMatch = entry.match(/^\$(\d+(?:\.\d+)?) off (.+)$/);
        const match = percentMatch ?? fixedMatch;
        const type = percentMatch ? ("percentage" as const) : ("fixed" as const);
        if (match) {
          const rest = match[2];
          // Split target from label on the first " - " separator.
          const dashIdx = rest.indexOf(" - ");
          const rawTargetToken = (dashIdx >= 0 ? rest.slice(0, dashIdx) : rest).trim();
          const labelPart = dashIdx >= 0 ? rest.slice(dashIdx + 3).trim() : "";
          // Try the full token first, then fall back to the first word
          // (back-compat with old single-word target serializations).
          const resolved =
            parseTargetToken(rawTargetToken) ??
            parseTargetToken(rawTargetToken.split(/\s+/)[0]);
          return {
            type,
            value: parseFloat(match[1]),
            target: resolved ?? "rental",
            label: resolved ? labelPart : rest, // unknown target → keep full text as label
          };
        }
        return { type: "fixed" as const, value: currentDiscountAmount, target: "rental", label: entry };
      });
      setDiscountRows(parsed.length > 0 ? parsed : [{ type: "fixed", value: currentDiscountAmount, target: "rental", label: currentDiscountLabel }]);
    } else {
      setDiscountRows([]);
    }
    setIsEditingDiscount(true);
  };

  const calculateNewDiscountAmount = () => {
    return discountRows.reduce((total, row) => {
      if (row.value <= 0) return total;
      let applicableAmount = 0;
      if (row.target === "entire_reservation") {
        const extrasTotal = reservationExtras.reduce((sum, e) => sum + (e.total_price || 0), 0);
        applicableAmount = baseRentalCost + pickupFee + dropoffFee + extrasTotal;
      }
      else if (row.target === "rental") applicableAmount = baseRentalCost;
      else if (row.target === "delivery") applicableAmount = pickupFee + dropoffFee;
      else if (row.target === "both") applicableAmount = baseRentalCost + pickupFee + dropoffFee;
      else {
        const extra = reservationExtras.find((e) => e.rental_extra_id === row.target);
        applicableAmount = extra?.total_price || 0;
      }
      if (row.type === "percentage") {
        return total + Math.min(applicableAmount, applicableAmount * (row.value / 100));
      }
      return total + Math.min(applicableAmount, row.value);
    }, 0);
  };

  const buildDiscountLabel = (rows: typeof discountRows) => {
    const activeRows = rows.filter(r => r.value > 0);
    return activeRows.length > 0
      ? activeRows.map(r =>
          `${r.type === "percentage" ? `${r.value}%` : `$${r.value}`} off ${formatTarget(r.target)}${r.label ? ` - ${r.label}` : ""}`
        ).join("; ")
      : null;
  };

  const handleConfirmDiscountSave = () => {
    const newDiscountAmount = calculateNewDiscountAmount();
    const discountLabel = buildDiscountLabel(discountRows);
    setPendingDiscountAmount(newDiscountAmount);
    setPendingDiscountLabel(discountLabel);
    setShowDiscountConfirm(true);
  };

  const handleDirectSaveDiscount = async (sendEmail: boolean) => {
    const newDiscountAmount = calculateNewDiscountAmount();
    const discountLabel = buildDiscountLabel(discountRows);
    setPendingDiscountAmount(newDiscountAmount);
    setPendingDiscountLabel(discountLabel);
    await handleSaveDiscountInternal(newDiscountAmount, discountLabel, sendEmail);
  };

  const handleSaveDiscountInternal = async (discountAmount: number, discountLabel: string | null, sendEmail: boolean) => {
    setIsSavingDiscount(true);
    setShowDiscountConfirm(false);
    try {
      const newSubtotal = subtotalBeforeDiscount - discountAmount;
      const newTaxResult = calculateTax(newSubtotal, taxRate, ratesIncludeTax);
      const newGrandTotal = newTaxResult.total;

      await updateReservation.mutateAsync({
        id: reservation.id,
        total_amount: newGrandTotal,
        subtotal_before_discount: subtotalBeforeDiscount,
      });

      if (rentalInvoice) {
        const discountInvoiceUpdate: any = {
          id: rentalInvoice.id,
          subtotal: subtotalBeforeDiscount,
          discount_amount: discountAmount > 0 ? discountAmount : null,
          tax_amount: newTaxResult.taxAmount,
          total_amount: newGrandTotal,
          notes: discountLabel,
        };
        if (rentalInvoice.zoho_sync_status === "synced") {
          discountInvoiceUpdate.zoho_sync_status = "pending";
        }
        await updateInvoice.mutateAsync(discountInvoiceUpdate);
        // Rebuild line items so PDFs/details reflect current reservation state
        await rebuildRentalInvoiceLineItems();
      }

      if (sendEmail) {
        try {
          await supabase.functions.invoke("send-reservation-email", {
            body: { reservationId: reservation.id, emailType: "modification" },
          });
          toast.success("Discount applied and confirmation email sent!");
        } catch {
          toast.success("Discount applied but email could not be sent");
        }
      } else {
        toast.success("Discount applied successfully");
      }

      setIsEditingDiscount(false);
      onUpdate();
    } catch (error) {
      console.error("Error saving discount:", error);
      toast.error("Failed to save discount");
    } finally {
      setIsSavingDiscount(false);
    }
  };

  const handleSaveDiscount = async (sendEmail: boolean) => {
    await handleSaveDiscountInternal(pendingDiscountAmount, pendingDiscountLabel, sendEmail);
  };


  const getCategoryColor = (category: string | null) => {
    switch (category) {
      case "insurance":
        return "bg-blue-500/10 text-blue-700 border-blue-200";
      case "equipment":
        return "bg-green-500/10 text-green-700 border-green-200";
      case "service":
        return "bg-purple-500/10 text-purple-700 border-purple-200";
      case "fee":
        return "bg-orange-500/10 text-orange-700 border-orange-200";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  // Helper to normalize dates to start of day for comparison (ignoring time)
  const normalizeDate = (date: Date) => {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };

  // Filter vehicles available for the selected edit dates (excluding current reservation)
  const availableVehicles = useMemo(() => {
    const checkStartDate = normalizeDate(editData.start_date);
    const checkEndDate = normalizeDate(editData.end_date);

    return vehicles.filter((v) => {
      // Always include current vehicle as an option
      if (v.id === reservation.vehicle_id) return true;
      
      // Exclude vehicles in maintenance
      if (v.status === "maintenance") return false;

      // Check for conflicts with other reservations (excluding current one)
      const hasConflict = allReservations.some((res) => {
        // Skip cancelled, completed, and current reservation
        if (res.status === "cancelled" || res.status === "completed") return false;
        if (res.id === reservation.id) return false;
        if (res.vehicle_id !== v.id) return false;

        const resStart = normalizeDate(new Date(res.start_date));
        const resEnd = normalizeDate(new Date(res.end_date));
        
        // Check date overlap: ranges overlap if (StartA <= EndB) AND (EndA >= StartB)
        return checkStartDate <= resEnd && checkEndDate >= resStart;
      });

      return !hasConflict;
    });
  }, [vehicles, allReservations, editData.start_date, editData.end_date, reservation.id, reservation.vehicle_id]);

  if (isEditing) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold">Edit Reservation</h3>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={handleCancelEdit}>
              <X className="mr-1 h-4 w-4" />
              Cancel
            </Button>
            <Button size="sm" onClick={handleSave} disabled={updateReservation.isPending}>
              {updateReservation.isPending ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-1 h-4 w-4" />
              )}
              Save
            </Button>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {/* Status */}
          <div className="space-y-2">
            <Label>Status</Label>
            <Select
              value={editData.status}
              onValueChange={(value) => setEditData(prev => ({ ...prev, status: value as ReservationStatus }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map(option => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Vehicle */}
          <div className="space-y-2">
            <Label>Vehicle</Label>
            <Select
              value={editData.vehicle_id}
              onValueChange={(value) => setEditData(prev => ({ ...prev, vehicle_id: value }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select vehicle" />
              </SelectTrigger>
              <SelectContent>
                {availableVehicles.length === 0 ? (
                  <div className="px-2 py-4 text-center text-sm text-muted-foreground">
                    No vehicles available for these dates
                  </div>
                ) : (
                  availableVehicles.map(v => {
                    const isCurrentVehicle = v.id === reservation.vehicle_id;
                    return (
                      <SelectItem key={v.id} value={v.id}>
                        {v.car_models?.brand} {v.car_models?.model} - {v.license_plate}
                        {isCurrentVehicle && " (current)"}
                      </SelectItem>
                    );
                  })
                )}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {availableVehicles.length} vehicle{availableVehicles.length !== 1 ? "s" : ""} available for selected dates
            </p>
            {editData.vehicle_id !== reservation.vehicle_id && (
              <div className="flex items-center gap-2 mt-2 p-2 rounded-md bg-muted/50 border">
                <Switch
                  id="keep-pricing"
                  checked={keepPricing}
                  onCheckedChange={setKeepPricing}
                />
                <Label htmlFor="keep-pricing" className="text-sm cursor-pointer">
                  Keep current pricing (vehicle swap)
                </Label>
              </div>
            )}
          </div>

          {/* Pickup Date & Time */}
          <div className="space-y-2">
            <Label>Pickup Date & Time</Label>
            <div className="flex gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "flex-1 justify-start text-left font-normal",
                      !editData.start_date && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {editData.start_date ? format(editData.start_date, "PPP") : "Pick a date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={editData.start_date}
                    onSelect={(date) => date && setEditData(prev => ({ ...prev, start_date: date }))}
                    defaultMonth={editData.start_date}
                    initialFocus
                    className="p-3 pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
              <TimeSelect
                value={editData.start_time}
                onChange={(time) => setEditData(prev => ({ ...prev, start_time: time }))}
                className="w-[110px]"
              />
            </div>
          </div>

          {/* Return Date & Time */}
          <div className="space-y-2">
            <Label>Return Date & Time</Label>
            <div className="flex gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "flex-1 justify-start text-left font-normal",
                      !editData.end_date && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {editData.end_date ? format(editData.end_date, "PPP") : "Pick a date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={editData.end_date}
                    onSelect={(date) => date && setEditData(prev => ({ ...prev, end_date: date }))}
                    disabled={(date) => date < editData.start_date}
                    defaultMonth={editData.end_date}
                    initialFocus
                    className="p-3 pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
              <TimeSelect
                value={editData.end_time}
                onChange={(time) => setEditData(prev => ({ ...prev, end_time: time }))}
                className="w-[110px]"
              />
            </div>
          </div>

          {/* Pickup Location */}
          <div className="space-y-2">
            <Label>Pickup Location</Label>
            <Select
              value={editData.pickup_location_id || "none"}
              onValueChange={(value) => setEditData(prev => ({ ...prev, pickup_location_id: value === "none" ? "" : value }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select location" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No specific location</SelectItem>
                {locations.map(loc => (
                  <SelectItem key={loc.id} value={loc.id}>
                    {loc.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Return Location */}
          <div className="space-y-2">
            <Label>Return Location</Label>
            <Select
              value={editData.return_location_id || "none"}
              onValueChange={(value) => setEditData(prev => ({ ...prev, return_location_id: value === "none" ? "" : value }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select location" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No specific location</SelectItem>
                {locations.map(loc => (
                  <SelectItem key={loc.id} value={loc.id}>
                    {loc.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-2">
          <Label>Communication Preference</Label>
          <Select
            value={editData.communication_preference}
            onValueChange={(value) => setEditData(prev => ({ ...prev, communication_preference: value }))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="email">Email</SelectItem>
              <SelectItem value="whatsapp">WhatsApp</SelectItem>
              <SelectItem value="both">Both</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Local Address</Label>
          <Input
            value={editData.local_address}
            onChange={(e) => setEditData(prev => ({ ...prev, local_address: e.target.value }))}
            placeholder="Hotel name, resort, or local address"
          />
        </div>

        <div className="space-y-2">
          <Label>Notes</Label>
          <Textarea
            value={editData.notes}
            onChange={(e) => setEditData(prev => ({ ...prev, notes: e.target.value }))}
            placeholder="Add notes..."
            rows={3}
          />
        </div>
      </div>
    );
  }

  const handleSendUpdateEmail = async () => {
    setSendingUpdateEmail(true);
    try {
      await supabase.functions.invoke("send-reservation-email", {
        body: { reservationId: reservation.id, emailType: "modification" },
      });
      toast.success("Update confirmation email sent to customer");
    } catch {
      toast.error("Failed to send update email");
    } finally {
      setSendingUpdateEmail(false);
      setShowChangesSummary(false);
    }
  };

  const handleDismissChanges = () => {
    toast.success("Reservation updated successfully");
    setShowChangesSummary(false);
  };

  return (
    <>
      {/* Changes Summary Dialog */}
      <AlertDialog open={showChangesSummary} onOpenChange={setShowChangesSummary}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Save className="h-5 w-5 text-primary" />
              Reservation Updated
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  The following changes were saved:
                </p>
                <div className="rounded-md border bg-muted/30 divide-y">
                  {changesSummary.map((change, i) => (
                    <div key={i} className="px-3 py-2 space-y-0.5">
                      <p className="text-xs font-medium text-foreground">{change.label}</p>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-muted-foreground line-through">{change.from}</span>
                        <span className="text-muted-foreground">→</span>
                        <span className="font-medium text-foreground">{change.to}</span>
                      </div>
                    </div>
                  ))}
                </div>
                {/* Affected Documents */}
                <div className="rounded-md border border-border bg-muted/20 p-3 space-y-1.5">
                  <p className="text-xs font-semibold text-foreground uppercase tracking-wide">Affected Documents</p>
                  {affectedDocuments.map((doc, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs text-muted-foreground">
                      {doc.icon === "check" && <CheckCircle2 className="h-3.5 w-3.5 text-primary" />}
                      {doc.icon === "file" && <FileText className="h-3.5 w-3.5 text-muted-foreground" />}
                      {doc.icon === "sync" && <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />}
                      <span>{doc.text}</span>
                    </div>
                  ))}
                </div>
                {reservation.clients?.email && (
                  <p className="text-sm text-muted-foreground">
                    Would you like to notify <span className="font-medium text-foreground">{reservation.clients.email}</span> about these changes?
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleDismissChanges}>
              Don't Send
            </AlertDialogCancel>
            {reservation.clients?.email && (
              <Button
                onClick={handleSendUpdateEmail}
                disabled={sendingUpdateEmail}
              >
                {sendingUpdateEmail ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Mail className="mr-2 h-4 w-4" />
                )}
                Send Email
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="space-y-4">
        {/* Risk Badge */}
        {riskScore && !riskScore.dismissed && (
          <div className="space-y-2">
            <RiskBadge
              level={riskScore.level}
              reasons={riskScore.reasons}
              reservationId={reservation.id}
              prominent
              onDismiss={() => user && dismissRisk.mutate({
                reservationId: reservation.id,
                riskLevel: riskScore.level,
                reasons: riskScore.reasons,
                userId: user.id,
              })}
            />
            {(riskScore.level === "medium" || riskScore.level === "high") && reservation.clients?.phone && (
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={() => {
                  const businessName = settings.find(s => s.key === "company_name")?.value || "our team";
                  const clientName = reservation.clients?.first_name || "there";
                  const rentalDate = format(new Date(reservation.start_date), "MMM d");
                  openWhatsApp(
                    reservation.clients!.phone,
                    `Hi ${clientName}, just checking in about your rental on ${rentalDate}. Let us know if everything is still on track! – ${businessName}`
                  );
                }}
              >
                <MessageCircle className="h-4 w-4" />
                Message on WhatsApp
              </Button>
            )}
          </div>
        )}

        <div className="flex items-center justify-end">
          <Button variant="outline" size="sm" onClick={handleStartEdit}>
            <Edit2 className="mr-1 h-4 w-4" />
            Edit
          </Button>
        </div>

      <div className="grid md:grid-cols-2 gap-4">
        {/* Reservation Info */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarIcon className="h-4 w-4" />
              Reservation Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Pickup Date</span>
              <span className="font-medium">{formatReservationDateTime(startDate)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Return Date</span>
              <span className="font-medium">{formatReservationDateTime(endDate)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Duration</span>
              <span className="font-medium">{rentalDays} days</span>
            </div>
            {(() => {
              const resDob = (reservation as any).date_of_birth;
              const clientDob = reservation.clients?.date_of_birth;
              const dob = resDob || clientDob;
              const minAge = parseInt(settings.find(s => s.key === "minimum_age")?.value || "0") || null;
              if (!dob) return null;
              const age = calculateAge(dob);
              const underAge = minAge && age < minAge;
              return (
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Customer DOB / Age</span>
                  <span className="font-medium flex items-center gap-2">
                    {new Date(dob + "T00:00:00").toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}
                    {" "}({age} yrs)
                    {underAge && (
                      <Badge variant="destructive" className="text-xs">Under {minAge}</Badge>
                    )}
                  </span>
                </div>
              );
            })()}
            {reservation.pickup_location && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Pickup Location</span>
                <span className="font-medium text-right">{reservation.pickup_location.name}</span>
              </div>
            )}
            {reservation.return_location && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Return Location</span>
                <span className="font-medium text-right">{reservation.return_location.name}</span>
              </div>
            )}
            {reservation.pickup_location_details && (
              <div className="flex flex-col gap-1 pt-1">
                <span className="text-muted-foreground text-sm">Pickup Address / Hotel</span>
                <div className="flex items-start gap-2 rounded-md bg-muted border px-3 py-2 text-sm font-medium">
                  <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
                  <span>{reservation.pickup_location_details}</span>
                </div>
              </div>
            )}
            {(reservation as any).return_location_details && (
              <div className="flex flex-col gap-1 pt-1">
                <span className="text-muted-foreground text-sm">Drop-off Address / Hotel</span>
                <div className="flex items-start gap-2 rounded-md bg-muted border px-3 py-2 text-sm font-medium">
                  <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
                  <span>{(reservation as any).return_location_details}</span>
                </div>
              </div>
            )}
            {(reservation as any).local_address && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Local Address</span>
                <span className="font-medium text-right">{(reservation as any).local_address}</span>
              </div>
            )}
            {reservation.notes && (
              <>
                <Separator />
                <div>
                  <span className="text-muted-foreground text-sm">Notes</span>
                  <p className="text-sm mt-1">{reservation.notes}</p>
                </div>
              </>
            )}
            {(reservation as any).has_separate_biller && (
              <>
                <Separator />
                <div className="space-y-2">
                  <span className="text-muted-foreground text-sm font-medium flex items-center gap-1">
                    <Building2 className="h-3.5 w-3.5" />
                    Biller Information
                  </span>
                  <div className="rounded-md bg-muted border px-3 py-2 text-sm space-y-1">
                    {(reservation as any).biller_name && <p className="font-medium">{(reservation as any).biller_name}</p>}
                    {(reservation as any).biller_email && <p className="text-muted-foreground">{(reservation as any).biller_email}</p>}
                    {(reservation as any).biller_address && <p className="text-muted-foreground">{(reservation as any).biller_address}</p>}
                  </div>
                </div>
              </>
            )}
            {(reservation as any).billing_organisation_id && (
              <>
                <Separator />
                <div className="space-y-2">
                  <span className="text-muted-foreground text-sm font-medium flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5" />
                    Document Routing
                  </span>
                  <div className="rounded-md bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 px-3 py-2 text-sm space-y-1">
                    <p>Driver documents → {reservation.clients?.email || "client email"}</p>
                    <p>Invoice → {(reservation as any).biller_email || "organisation email"}</p>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Vehicle Info */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Car className="h-4 w-4" />
              Vehicle Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {carModel?.image_url && (
              <div className="aspect-video rounded-md overflow-hidden bg-muted mb-3">
                <img
                  src={carModel.image_url}
                  alt={`${carModel.brand} ${carModel.model}`}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Vehicle</span>
              <span className="font-medium">
                {carModel ? `${carModel.brand} ${carModel.model}` : "N/A"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">License Plate</span>
              <span className="font-medium">{vehicle?.license_plate || "N/A"}</span>
            </div>
            {vehicle?.color && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Color</span>
                <span className="font-medium">{vehicle.color}</span>
              </div>
            )}
            {carModel?.transmission && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Transmission</span>
                <span className="font-medium capitalize">{carModel.transmission}</span>
              </div>
            )}
            {carModel?.fuel_type && (
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Fuel Type</span>
                <span className="font-medium capitalize flex items-center gap-1">
                  <Fuel className="h-3 w-3" />
                  {carModel.fuel_type}
                </span>
              </div>
            )}
            {carModel?.seats != null && carModel.seats > 0 && (
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Seats</span>
                <span className="font-medium flex items-center gap-1">
                  <Users className="h-3 w-3" />
                  {carModel.seats}
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Deposit Status Card */}
      {reservation.deposit_amount != null && reservation.deposit_amount > 0 && (
        <DepositStatusCard
          reservation={reservation}
          onDepositUpdate={async (received) => {
            try {
              await updateReservation.mutateAsync({
                id: reservation.id,
                deposit_received: received,
                deposit_received_at: received ? new Date().toISOString() : null,
              });
              toast.success(received ? "Deposit marked as received" : "Deposit status updated");
              onUpdate();
            } catch (error) {
              toast.error("Failed to update deposit status");
            }
          }}
          isUpdating={updateReservation.isPending}
        />
      )}

      {/* Extras & Add-ons */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Package className="h-4 w-4" />
              Extras & Add-ons
            </CardTitle>
            {!isAddingExtra && availableExtras.length > 0 && (
              <Button variant="outline" size="sm" onClick={() => setIsAddingExtra(true)}>
                <Plus className="mr-1 h-4 w-4" />
                Add Extra
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Add new extra form */}
          {isAddingExtra && (
            <div className="border rounded-lg p-4 bg-muted/30 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-medium">Add Extra</h4>
                <Button variant="ghost" size="sm" onClick={() => setIsAddingExtra(false)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <div className="grid md:grid-cols-3 gap-4">
                <div className="md:col-span-2 space-y-2">
                  <Label>Select Extra</Label>
                  <Select value={selectedExtraId} onValueChange={setSelectedExtraId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose an extra..." />
                    </SelectTrigger>
                    <SelectContent>
                      {availableExtras.map((extra) => (
                        <SelectItem key={extra.id} value={extra.id}>
                          {extra.name} - ${extra.daily_rate}/day
                          {extra.flat_fee ? ` + $${extra.flat_fee} flat` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Quantity</Label>
                  <Input
                    type="number"
                    min={1}
                    value={extraQuantity}
                    onChange={(e) => setExtraQuantity(parseInt(e.target.value) || 1)}
                  />
                </div>
              </div>

              {selectedExtraId && (
                <div className="flex items-center justify-between bg-background p-3 rounded-md">
                  <span className="text-sm text-muted-foreground">
                    Price for {rentalDays} days × {extraQuantity}:
                  </span>
                  <span className="font-semibold">
                    ${calculateExtraPrice(
                      rentalExtras.find((e) => e.id === selectedExtraId)!,
                      extraQuantity
                    ).toFixed(2)}
                  </span>
                </div>
              )}

              <Button
                onClick={handleAddExtra}
                disabled={!selectedExtraId || addExtra.isPending}
                className="w-full"
              >
                {addExtra.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="mr-2 h-4 w-4" />
                )}
                Add Extra
              </Button>
            </div>
          )}

          {/* Current extras list */}
          {reservationExtras.length > 0 ? (
            <div className="space-y-2">
              {reservationExtras.map((resExtra) => (
                <div
                  key={resExtra.id}
                  className="flex items-center justify-between border rounded-lg p-3"
                >
                  <div className="flex items-center gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">
                          {resExtra.rental_extras?.name || "Unknown Extra"}
                        </span>
                        {resExtra.rental_extras?.category && (
                          <Badge
                            variant="outline"
                            className={getCategoryColor(resExtra.rental_extras.category)}
                          >
                            {resExtra.rental_extras.category}
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {resExtra.quantity > 1 ? `${resExtra.quantity}x ` : ""}
                        {resExtra.rental_extras?.daily_rate 
                          ? `$${resExtra.rental_extras.daily_rate}/day × ${rentalDays} days`
                          : `$${resExtra.unit_price.toFixed(2)}`
                        }
                        {resExtra.rental_extras?.flat_fee && resExtra.rental_extras.flat_fee > 0 
                          ? ` + $${resExtra.rental_extras.flat_fee} flat` 
                          : ""
                        }
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold">${resExtra.total_price.toFixed(2)}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => handleRemoveExtra(resExtra.id, resExtra.total_price)}
                      disabled={removeExtra.isPending}
                    >
                      {removeExtra.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-4 text-muted-foreground">
              <p className="text-sm">No extras added</p>
              {availableExtras.length > 0 && !isAddingExtra && (
                <Button
                  variant="link"
                  size="sm"
                  className="mt-1"
                  onClick={() => setIsAddingExtra(true)}
                >
                  Add your first extra
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Discount Card */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Tag className="h-4 w-4" />
              Discount / Special Rate
            </CardTitle>
            {!isEditingDiscount && (
              <Button variant="outline" size="sm" onClick={handleStartEditDiscount}>
                <Edit2 className="mr-1 h-4 w-4" />
                {currentDiscountAmount > 0 ? "Edit" : "Add Discount"}
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {isEditingDiscount ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Discount rows</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setDiscountRows(prev => [...prev, { type: "fixed", value: 0, target: "entire_reservation", label: "" }])}
                >
                  <Plus className="mr-1 h-3 w-3" />
                  Add Row
                </Button>
              </div>

              {discountRows.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-2">No discounts. Click "Add Row" to add one.</p>
              )}

              {discountRows.map((row, index) => (
                <div key={index} className="border rounded-lg p-3 space-y-3 bg-muted/30">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">Discount {index + 1}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-destructive hover:text-destructive"
                      onClick={() => setDiscountRows(prev => prev.filter((_, i) => i !== index))}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Type</Label>
                      <Select
                        value={row.type}
                        onValueChange={(v) => setDiscountRows(prev => prev.map((r, i) => i === index ? { ...r, type: v as "percentage" | "fixed", value: 0 } : r))}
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
                    <div className="space-y-1.5">
                      <Label className="text-xs">{row.type === "percentage" ? "% off" : "Amount ($)"}</Label>
                      <Input
                        type="number"
                        min={0}
                        max={row.type === "percentage" ? 100 : undefined}
                        step={row.type === "percentage" ? 1 : 0.01}
                        className="h-9"
                        value={row.value || ""}
                        onChange={(e) => setDiscountRows(prev => prev.map((r, i) => i === index ? { ...r, value: parseFloat(e.target.value) || 0 } : r))}
                        placeholder={row.type === "percentage" ? "10" : "25.00"}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Apply to</Label>
                      <Select
                        value={row.target}
                        onValueChange={(v) => setDiscountRows(prev => prev.map((r, i) => i === index ? { ...r, target: v } : r))}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="entire_reservation">Entire reservation</SelectItem>
                          <SelectItem value="rental">Rental rate</SelectItem>
                          {(pickupFee > 0 || dropoffFee > 0) && (
                            <SelectItem value="delivery">Pickup & drop-off fees</SelectItem>
                          )}
                          {reservationExtras.map((resExtra) => {
                            const extraInfo = rentalExtras.find(e => e.id === resExtra.rental_extra_id);
                            return (
                              <SelectItem key={resExtra.rental_extra_id} value={resExtra.rental_extra_id}>
                                {extraInfo?.name || "Add-on"}
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Reason (optional)</Label>
                    <Input
                      className="h-9"
                      value={row.label}
                      onChange={(e) => setDiscountRows(prev => prev.map((r, i) => i === index ? { ...r, label: e.target.value } : r))}
                      placeholder="e.g. Returning customer, Special rate"
                    />
                  </div>
                </div>
              ))}

              {calculateNewDiscountAmount() > 0 && (
                <div className="bg-muted/50 border rounded-md p-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Total discount:</span>
                    <span className="font-semibold text-green-600">-${calculateNewDiscountAmount().toFixed(2)}</span>
                  </div>
                </div>
              )}

              <div className="flex gap-2 justify-end pt-2">
                <Button variant="outline" size="sm" onClick={() => setIsEditingDiscount(false)} disabled={isSavingDiscount}>
                  Cancel
                </Button>
                {currentDiscountAmount > 0 ? (
                  <Button size="sm" onClick={handleConfirmDiscountSave} disabled={isSavingDiscount}>
                    {isSavingDiscount ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />}
                    Save Discount
                  </Button>
                ) : (
                  <>
                    <Button variant="outline" size="sm" onClick={() => handleDirectSaveDiscount(false)} disabled={isSavingDiscount}>
                      {isSavingDiscount ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />}
                      Save
                    </Button>
                    <Button size="sm" onClick={() => handleDirectSaveDiscount(true)} disabled={isSavingDiscount}>
                      {isSavingDiscount ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Mail className="mr-1 h-4 w-4" />}
                      Save & Send Email
                    </Button>
                  </>
                )}
              </div>
            </div>
          ) : currentDiscountAmount > 0 ? (
            <div className="flex justify-between items-center">
              <div>
                <p className="text-sm text-muted-foreground">{currentDiscountLabel || "Custom discount"}</p>
              </div>
              <span className="font-semibold text-green-600">-${currentDiscountAmount.toFixed(2)}</span>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No discount applied</p>
          )}
        </CardContent>
      </Card>

      {/* Unified Pricing Summary */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <DollarSign className="h-4 w-4" />
            Total Price Breakdown
          </CardTitle>
        </CardHeader>
        <CardContent>
          {(() => {
            const showInclBreakdown = ratesIncludeTax && taxRate > 0;
            // Show all line items at GROSS (tax-inclusive) amounts. Extract tax once from the final total.
            const rentalLabel = `Vehicle Rental (${rentalDays} days × $${reservation.daily_rate}/day)`;
            const fullRateRental = pricingBreakdown.fullRateRentalSubtotal;
            const tieredDisc = pricingBreakdown.tieredDiscountAmount;
            const tieredLabel = pricingBreakdown.tieredDiscountLabel;
            const displayTotal = pricingBreakdown.total;
            const inclusiveTaxInfo = showInclBreakdown ? extractTaxFromInclusive(displayTotal, taxRate) : null;

            return (
              <div className="space-y-2">
                {/* Base Rental (full rate) — gross amount */}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    {rentalLabel}
                  </span>
                  <span>${(tieredDisc > 0 ? fullRateRental : baseRentalCost).toFixed(2)}</span>
                </div>

                {/* Tiered Discount (weekly/monthly) — gross amount */}
                {tieredDisc > 0 && (
                  <div className="flex justify-between text-green-600">
                    <span>{tieredLabel}</span>
                    <span>-${tieredDisc.toFixed(2)}</span>
                  </div>
                )}

                {/* Location Fees — gross amounts */}
                {pickupFee > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Pickup Fee</span>
                    <span>${pickupFee.toFixed(2)}</span>
                  </div>
                )}
                {dropoffFee > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Drop-off Fee</span>
                    <span>${dropoffFee.toFixed(2)}</span>
                  </div>
                )}

                {/* Extras — gross amounts */}
                {reservationExtras.length > 0 && (
                  <>
                    <Separator className="my-2" />
                    <div className="text-sm font-medium text-muted-foreground mb-1">Extras</div>
                    {reservationExtras.map((resExtra) => (
                      <div key={resExtra.id} className="flex justify-between text-sm">
                        <span className="text-muted-foreground pl-2">
                          {resExtra.rental_extras?.name}
                          {resExtra.quantity > 1 ? ` (×${resExtra.quantity})` : ""}
                        </span>
                        <span>${resExtra.total_price.toFixed(2)}</span>
                      </div>
                    ))}
                  </>
                )}

                <Separator className="my-2" />

                {/* Subtotal — sum of the gross line items shown above (always pre-discount) */}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span>${subtotalBeforeDiscount.toFixed(2)}</span>
                </div>

                {/* Discount */}
                {currentDiscountAmount > 0 && (
                  <div className="flex justify-between text-sm text-green-600">
                    <span>Discount {currentDiscountLabel ? `(${currentDiscountLabel})` : ""}</span>
                    <span>-${currentDiscountAmount.toFixed(2)}</span>
                  </div>
                )}

                {/* Deposit */}
                {reservation.deposit_amount != null && reservation.deposit_amount > 0 && (
                  <>
                    <Separator className="my-2" />
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Security Deposit (refundable)</span>
                      <div className="flex items-center gap-2">
                        <span>${reservation.deposit_amount.toFixed(2)}</span>
                        {reservation.deposit_received ? (
                          <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">
                            Received
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="bg-muted text-muted-foreground">
                            Pending
                          </Badge>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {/* Tax — shown as exclusive additive line when not inclusive */}
                {!showInclBreakdown && taxAmount > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Tax ({taxRate}%)</span>
                    <span>${taxAmount.toFixed(2)}</span>
                  </div>
                )}

                <Separator className="my-2" />

                {/* Grand Total */}
                <div className="flex justify-between text-lg font-bold">
                  <span>Total Amount</span>
                  <span className="text-primary">${grandTotal.toFixed(2)}</span>
                </div>

                {/* Tax informational line for inclusive mode */}
                {showInclBreakdown && (inclusiveTaxInfo?.tax ?? taxAmount) > 0 && (
                  <div className="flex justify-between text-sm text-muted-foreground">
                    <span>Incl. Tax ({taxRate}%)</span>
                    <span>${(inclusiveTaxInfo?.tax ?? taxAmount).toFixed(2)}</span>
                  </div>
                )}
              </div>
            );
          })()}
        </CardContent>
      </Card>
    </div>

    {/* Discount Changes Confirmation Dialog */}
    <AlertDialog open={showDiscountConfirm} onOpenChange={setShowDiscountConfirm}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Confirm Discount Changes</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">Review the pricing changes before saving:</p>
              <div className="rounded-lg border bg-muted/30 p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal (before discount)</span>
                  <span>${subtotalBeforeDiscount.toFixed(2)}</span>
                </div>
                {pendingDiscountAmount > 0 && (
                  <div className="flex justify-between text-green-600">
                    <span>Discount</span>
                    <span>-${pendingDiscountAmount.toFixed(2)}</span>
                  </div>
                )}
                {(() => {
                  const newSub = subtotalBeforeDiscount - pendingDiscountAmount;
                  const newTax = calculateTax(newSub, taxRate, ratesIncludeTax);
                  return (
                    <>
                      {taxRate > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Tax ({taxRate}%)</span>
                          <span>${newTax.taxAmount.toFixed(2)}</span>
                        </div>
                      )}
                      <Separator className="my-1" />
                      <div className="flex justify-between font-semibold text-base">
                        <span>New Total</span>
                        <span className="text-primary">${newTax.total.toFixed(2)}</span>
                      </div>
                      {reservation.total_amount !== newTax.total && (
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>Previous Total</span>
                          <span className="line-through">${reservation.total_amount.toFixed(2)}</span>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
              {/* Affected Documents */}
              <div className="rounded-md border border-border bg-muted/20 p-3 space-y-1.5">
                <p className="text-xs font-semibold text-foreground uppercase tracking-wide">Affected Documents</p>
                {affectedDocuments.map((doc, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs text-muted-foreground">
                    {doc.icon === "check" && <CheckCircle2 className="h-3.5 w-3.5 text-primary" />}
                    {doc.icon === "file" && <FileText className="h-3.5 w-3.5 text-muted-foreground" />}
                    {doc.icon === "sync" && <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />}
                    <span>{doc.text}</span>
                  </div>
                ))}
              </div>
              <p className="text-sm text-muted-foreground">Would you like to notify the client about these changes?</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-col sm:flex-row gap-2">
          <AlertDialogCancel disabled={isSavingDiscount}>Cancel</AlertDialogCancel>
          <Button variant="outline" onClick={() => handleSaveDiscount(false)} disabled={isSavingDiscount}>
            {isSavingDiscount ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />}
            Save Only
          </Button>
          <Button onClick={() => handleSaveDiscount(true)} disabled={isSavingDiscount}>
            {isSavingDiscount ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Mail className="mr-1 h-4 w-4" />}
            Save & Email Client
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}

// Deposit Status Card Component
function DepositStatusCard({
  reservation,
  onDepositUpdate,
  isUpdating,
}: {
  reservation: Reservation;
  onDepositUpdate: (received: boolean) => Promise<void>;
  isUpdating: boolean;
}) {
  return (
    <Card className={reservation.deposit_received ? "border-green-200 bg-green-50/30" : "border-amber-200 bg-amber-50/30"}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <DollarSign className="h-4 w-4" />
          Deposit Status
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-medium">Security Deposit</p>
            <p className="text-2xl font-bold">${reservation.deposit_amount?.toFixed(2) || "0.00"}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">
              {reservation.deposit_received ? "Received" : "Mark as received"}
            </span>
            <Switch
              checked={reservation.deposit_received}
              onCheckedChange={onDepositUpdate}
              disabled={isUpdating}
            />
          </div>
        </div>
        {reservation.deposit_received && reservation.deposit_received_at && (
          <p className="text-xs text-muted-foreground">
            Received on {format(new Date(reservation.deposit_received_at), "PPP 'at' p")}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
