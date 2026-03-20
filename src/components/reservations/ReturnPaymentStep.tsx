import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { DollarSign, CreditCard, AlertTriangle, Check, Receipt, Fuel, Plus, Trash2, Zap, ExternalLink, Loader2, Percent } from "lucide-react";
import { Reservation } from "@/hooks/use-reservations";
import { Invoice } from "@/hooks/use-invoices";
import { useCurrency } from "@/hooks/use-currency";
import { useTenant } from "@/contexts/TenantContext";
import { useBusinessSettings } from "@/hooks/use-settings";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { calculateTax, extractTaxFromInclusive } from "@/lib/pricing-utils";
import { DamageMarker } from "./VehicleDamageDiagram";
import { parsePaymentSurcharges } from "@/components/settings/PaymentSettingsTab";

export interface ExtraCharge {
  id: string;
  description: string;
  amount: number;
}

export interface ReturnPaymentFormData {
  // Deposit handling
  refundDeposit: boolean;
  depositRefundAmount: number;
  applyDepositToDamages: boolean;
  depositAppliedAmount: number;
  // Remaining rental payment
  collectRemainingRental: boolean;
  remainingRentalAmount: number;
  // Damage payment
  collectDamagePayment: boolean;
  damagePaymentAmount: number;
  // Fuel payment
  applyDepositToFuel: boolean;
  depositAppliedToFuel: number;
  collectFuelPayment: boolean;
  fuelPaymentAmount: number;
  // Extra charges
  extraCharges: ExtraCharge[];
  applyDepositToExtras: boolean;
  depositAppliedToExtras: number;
  collectExtraPayment: boolean;
  extraPaymentAmount: number;
  // Payment details
  paymentMethod: string;
  totalCollected: number;
  totalRefunded: number;
}

interface ReturnPaymentStepProps {
  reservation: Reservation;
  rentalInvoice: Invoice | null;
  damageMarkers: DamageMarker[];
  depositReceived: number;
  fuelCharge: number;
  fuelDifferenceEighths: number;
  fuelPricePerEighth: number;
  pickupFuelLabel: string;
  returnFuelLabel: string;
  fuelExceptionLabel?: string | null;
  originalFuelCharge?: number;
  form: ReturnPaymentFormData;
  onChange: (form: ReturnPaymentFormData) => void;
}

export function ReturnPaymentStep({
  reservation,
  rentalInvoice,
  damageMarkers,
  depositReceived,
  fuelCharge,
  fuelDifferenceEighths,
  fuelPricePerEighth,
  pickupFuelLabel,
  returnFuelLabel,
  fuelExceptionLabel,
  originalFuelCharge,
  form,
  onChange,
}: ReturnPaymentStepProps) {
  const { format: formatCurrency } = useCurrency();
  const { tenantId } = useTenant();
  const { data: settings = [] } = useBusinessSettings();
  const [creatingCheckout, setCreatingCheckout] = useState(false);

  // Parse surcharges
  const surcharges = useMemo(() => parsePaymentSurcharges(settings), [settings]);

  // Parse enabled payment methods
  const enabledMethodsStr = settings.find((s) => s.key === "payment_methods_enabled")?.value;
  const enabledMethods: string[] = enabledMethodsStr
    ? (() => { try { return JSON.parse(enabledMethodsStr); } catch { return ["cash", "card", "bank_transfer"]; } })()
    : ["cash", "card", "bank_transfer"];

  const totalRental = reservation.total_amount || 0;
  const amountPaid = rentalInvoice?.amount_paid || 0;
  const remainingRental = Math.max(0, totalRental - amountPaid);
  
  // Calculate total damage costs
  const totalDamageCost = damageMarkers.reduce((sum, d) => sum + (d.repair_cost || 0), 0);
  
  // Calculate total extra charges
  const totalExtraCharges = form.extraCharges.reduce((sum, ec) => sum + (ec.amount || 0), 0);
  
  // Calculate net amounts - deposit waterfall: damages → fuel → extras
  const depositApplied = form.applyDepositToDamages ? Math.min(form.depositAppliedAmount, depositReceived, totalDamageCost) : 0;
  const remainingDepositAfterDamages = Math.max(0, depositReceived - depositApplied);
  const remainingDamageCost = Math.max(0, totalDamageCost - depositApplied);
  
  const fuelDepositApplied = form.applyDepositToFuel ? Math.min(form.depositAppliedToFuel, remainingDepositAfterDamages, fuelCharge) : 0;
  const remainingDepositAfterFuel = Math.max(0, remainingDepositAfterDamages - fuelDepositApplied);
  const remainingFuelCost = Math.max(0, fuelCharge - fuelDepositApplied);

  const extrasDepositApplied = form.applyDepositToExtras ? Math.min(form.depositAppliedToExtras, remainingDepositAfterFuel, totalExtraCharges) : 0;
  const remainingDepositAfterAll = Math.max(0, remainingDepositAfterFuel - extrasDepositApplied);
  const remainingExtraCost = Math.max(0, totalExtraCharges - extrasDepositApplied);

  // Total actually being collected in cash now (based on "collect now" toggles)
  const totalCollectingNow = 
    (form.collectRemainingRental ? form.remainingRentalAmount : 0) +
    (form.collectDamagePayment ? form.damagePaymentAmount : 0) +
    (form.collectFuelPayment ? form.fuelPaymentAmount : 0) +
    (form.collectExtraPayment ? form.extraPaymentAmount : 0);

  // Total customer obligation (always includes all charges regardless of collect toggles)
  const totalCustomerOwes = remainingRental + remainingDamageCost + remainingFuelCost + remainingExtraCost;
  
  const updateTotals = (updates: Partial<ReturnPaymentFormData>) => {
    const newForm = { ...form, ...updates };
    
    const currentExtraTotal = (newForm.extraCharges || []).reduce((sum: number, ec: ExtraCharge) => sum + (ec.amount || 0), 0);
    
    // Recalculate cascading deposit allocation
    const dmgApplied = newForm.applyDepositToDamages ? Math.min(newForm.depositAppliedAmount, depositReceived, totalDamageCost) : 0;
    const remainingAfterDmg = Math.max(0, depositReceived - dmgApplied);
    const fuelApplied = newForm.applyDepositToFuel ? Math.min(newForm.depositAppliedToFuel, remainingAfterDmg, fuelCharge) : 0;
    const remainingAfterFuel = Math.max(0, remainingAfterDmg - fuelApplied);
    const extApplied = newForm.applyDepositToExtras ? Math.min(newForm.depositAppliedToExtras, remainingAfterFuel, currentExtraTotal) : 0;
    const remainingAfterAll = Math.max(0, remainingAfterFuel - extApplied);
    
    // Correct the deposit amounts to prevent double-counting
    newForm.depositAppliedAmount = dmgApplied;
    newForm.depositAppliedToFuel = fuelApplied;
    newForm.depositAppliedToExtras = extApplied;
    
    // Update refund amount based on actual remaining deposit
    if (newForm.refundDeposit) {
      newForm.depositRefundAmount = remainingAfterAll;
    }
    
    // Update remaining amounts to collect
    const remDmg = Math.max(0, totalDamageCost - dmgApplied);
    const remFuel = Math.max(0, fuelCharge - fuelApplied);
    const remExtra = Math.max(0, currentExtraTotal - extApplied);
    if (newForm.collectDamagePayment) newForm.damagePaymentAmount = remDmg;
    if (newForm.collectFuelPayment) newForm.fuelPaymentAmount = remFuel;
    if (newForm.collectExtraPayment) newForm.extraPaymentAmount = remExtra;
    
    const toCollect = 
      (newForm.collectRemainingRental ? newForm.remainingRentalAmount : 0) +
      (newForm.collectDamagePayment ? newForm.damagePaymentAmount : 0) +
      (newForm.collectFuelPayment ? newForm.fuelPaymentAmount : 0) +
      (newForm.collectExtraPayment ? newForm.extraPaymentAmount : 0);
    const toRefund = newForm.refundDeposit ? newForm.depositRefundAmount : 0;
    
    onChange({
      ...newForm,
      totalCollected: toCollect,
      totalRefunded: toRefund,
    });
  };

  const hasRemainingRental = remainingRental > 0;
  const hasDamages = damageMarkers.length > 0;
  const hasFuelCharge = fuelCharge > 0;
  const hasDeposit = depositReceived > 0;
  const hasExtraCharges = totalExtraCharges > 0;

  // Extra charge management
  const addExtraCharge = () => {
    const newCharge: ExtraCharge = {
      id: crypto.randomUUID(),
      description: "",
      amount: 0,
    };
    updateTotals({ extraCharges: [...form.extraCharges, newCharge] });
  };

  const removeExtraCharge = (id: string) => {
    const updated = form.extraCharges.filter(ec => ec.id !== id);
    updateTotals({ extraCharges: updated });
  };

  const updateExtraCharge = (id: string, field: "description" | "amount", value: string | number) => {
    const updated = form.extraCharges.map(ec => 
      ec.id === id ? { ...ec, [field]: value } : ec
    );
    updateTotals({ extraCharges: updated });
  };

  return (
    <div className="space-y-4">
      {/* Overview */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Receipt className="h-4 w-4" />
            Payment Overview
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Rental Amount</span>
              <span>{formatCurrency(totalRental)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Amount Paid at Pickup</span>
              <span className="text-green-600">-{formatCurrency(amountPaid)}</span>
            </div>
            {hasDeposit && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Deposit Held</span>
                <span>{formatCurrency(depositReceived)}</span>
              </div>
            )}
            {remainingRental > 0 && (
              <div className="flex justify-between font-medium text-amber-600">
                <span>Remaining Rental Balance</span>
                <span>{formatCurrency(remainingRental)}</span>
              </div>
            )}
            {hasDamages && (
              <div className="flex justify-between font-medium text-destructive">
                <span>Damage Charges ({damageMarkers.length} items)</span>
                <span>{formatCurrency(totalDamageCost)}</span>
              </div>
            )}
            {(hasFuelCharge || (fuelExceptionLabel && fuelDifferenceEighths > 0)) && (
              <div>
                <div className="flex justify-between font-medium text-amber-600">
                  <span>Fuel Charges ({fuelDifferenceEighths} × 1/8 tank)</span>
                  <span>{formatCurrency(fuelCharge)}</span>
                </div>
                {fuelExceptionLabel && (
                  <p className="text-xs text-green-600 dark:text-green-400 mt-0.5">
                    🏷 {fuelExceptionLabel}
                    {originalFuelCharge && originalFuelCharge > fuelCharge
                      ? ` — Saved ${formatCurrency(originalFuelCharge - fuelCharge)}`
                      : ""}
                  </p>
                )}
              </div>
            )}
            {hasExtraCharges && (
              <div className="flex justify-between font-medium text-amber-600">
                <span>Extra Charges ({form.extraCharges.filter(ec => ec.amount > 0).length} items)</span>
                <span>{formatCurrency(totalExtraCharges)}</span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Deposit Handling */}
      {hasDeposit && (
        <Card className={hasDamages ? "border-amber-200 bg-amber-50/50" : "border-green-200 bg-green-50/50"}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <DollarSign className="h-4 w-4" />
              Security Deposit ({formatCurrency(depositReceived)})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {hasDamages ? (
              <>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Switch
                      id="apply-deposit"
                      checked={form.applyDepositToDamages}
                      onCheckedChange={(checked) => {
                        const dmgApplied = checked ? Math.min(depositReceived, totalDamageCost) : 0;
                        const remainAfterDmg = Math.max(0, depositReceived - dmgApplied);
                        const fuelApplied = form.applyDepositToFuel ? Math.min(remainAfterDmg, fuelCharge) : 0;
                        const remainAfterFuel = Math.max(0, remainAfterDmg - fuelApplied);
                        const extApplied = form.applyDepositToExtras ? Math.min(remainAfterFuel, totalExtraCharges) : 0;
                        updateTotals({
                          applyDepositToDamages: checked,
                          depositAppliedAmount: dmgApplied,
                          depositAppliedToFuel: fuelApplied,
                          depositAppliedToExtras: extApplied,
                          refundDeposit: (dmgApplied + fuelApplied + extApplied) < depositReceived,
                          depositRefundAmount: Math.max(0, depositReceived - dmgApplied - fuelApplied - extApplied),
                          collectDamagePayment: totalDamageCost > dmgApplied,
                          damagePaymentAmount: Math.max(0, totalDamageCost - dmgApplied),
                          collectFuelPayment: fuelCharge > fuelApplied,
                          fuelPaymentAmount: Math.max(0, fuelCharge - fuelApplied),
                          collectExtraPayment: totalExtraCharges > extApplied,
                          extraPaymentAmount: Math.max(0, totalExtraCharges - extApplied),
                        });
                      }}
                    />
                    <Label htmlFor="apply-deposit" className="font-medium">
                      Apply deposit to damage charges
                    </Label>
                  </div>
                </div>

                {form.applyDepositToDamages && (
                  <div className="space-y-3 pt-2 border-t">
                    <div className="space-y-2">
                      <Label>Amount to Apply to Damages</Label>
                      <Input
                        type="number"
                        value={form.depositAppliedAmount}
                        onChange={(e) => {
                          const applied = Math.min(parseFloat(e.target.value) || 0, depositReceived);
                          updateTotals({ 
                            depositAppliedAmount: applied,
                            depositRefundAmount: Math.max(0, depositReceived - applied),
                          });
                        }}
                        max={depositReceived}
                      />
                    </div>
                    {depositReceived > form.depositAppliedAmount && (
                      <div className="flex items-center gap-2 text-green-600">
                        <Check className="h-4 w-4" />
                        <span className="text-sm">
                          {formatCurrency(depositReceived - form.depositAppliedAmount)} to be refunded
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {!form.applyDepositToDamages && (
                  <div className="flex items-center gap-2 text-amber-600">
                    <AlertTriangle className="h-4 w-4" />
                    <span className="text-sm">
                      Full deposit of {formatCurrency(depositReceived)} will be refunded
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="flex items-center gap-2 text-green-600">
                <Check className="h-4 w-4" />
                <span className="text-sm">
                  No damages reported. Full deposit of {formatCurrency(depositReceived)} can be refunded.
                </span>
              </div>
            )}

            {/* Refund toggle */}
            {(depositReceived - (form.applyDepositToDamages ? form.depositAppliedAmount : 0)) > 0 && (
              <div className="pt-2 border-t">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Switch
                      id="refund-deposit"
                      checked={form.refundDeposit}
                      onCheckedChange={(checked) =>
                        updateTotals({
                          refundDeposit: checked,
                          depositRefundAmount: checked 
                            ? depositReceived - (form.applyDepositToDamages ? form.depositAppliedAmount : 0)
                            : 0,
                        })
                      }
                    />
                    <Label htmlFor="refund-deposit" className="font-medium">
                      Refund remaining deposit
                    </Label>
                  </div>
                  {form.refundDeposit && (
                    <span className="text-green-600 font-medium">
                      -{formatCurrency(form.depositRefundAmount)}
                    </span>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Remaining Rental Payment */}
      {hasRemainingRental && (
        <Card className="border-amber-200 bg-amber-50/50">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Remaining Rental Balance
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">Outstanding Amount</p>
                <p className="text-2xl font-bold text-amber-600">{formatCurrency(remainingRental)}</p>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="collect-rental"
                  checked={form.collectRemainingRental}
                  onCheckedChange={(checked) =>
                    updateTotals({
                      collectRemainingRental: checked,
                      remainingRentalAmount: checked ? remainingRental : 0,
                    })
                  }
                />
                <Label htmlFor="collect-rental" className="font-medium">
                  Collect Now
                </Label>
              </div>
            </div>

            {form.collectRemainingRental && (
              <div className="space-y-2 pt-2 border-t">
                <Label>Amount to Collect</Label>
                <Input
                  type="number"
                  value={form.remainingRentalAmount}
                  onChange={(e) =>
                    updateTotals({ remainingRentalAmount: parseFloat(e.target.value) || 0 })
                  }
                />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Damage Payment */}
      {hasDamages && totalDamageCost > 0 && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              Damage Charges
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2 text-sm">
              {damageMarkers.map((damage, idx) => (
                <div key={damage.id} className="flex justify-between">
                  <span className="capitalize">
                    {idx + 1}. {damage.damage_type.replace("_", " ")} ({damage.severity})
                  </span>
                  <span>{formatCurrency(damage.repair_cost || 0)}</span>
                </div>
              ))}
              <Separator />
              <div className="flex justify-between font-medium">
                <span>Total Damage Cost</span>
                <span>{formatCurrency(totalDamageCost)}</span>
              </div>
              {form.applyDepositToDamages && form.depositAppliedAmount > 0 && (
                <div className="flex justify-between text-green-600">
                  <span>Deposit Applied</span>
                  <span>-{formatCurrency(form.depositAppliedAmount)}</span>
                </div>
              )}
              {remainingDamageCost > 0 && (
                <div className="flex justify-between font-bold text-destructive">
                  <span>Remaining to Collect</span>
                  <span>{formatCurrency(remainingDamageCost)}</span>
                </div>
              )}
            </div>

            {remainingDamageCost > 0 && (
              <div className="pt-2 border-t">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Switch
                      id="collect-damage"
                      checked={form.collectDamagePayment}
                      onCheckedChange={(checked) =>
                        updateTotals({
                          collectDamagePayment: checked,
                          damagePaymentAmount: checked ? remainingDamageCost : 0,
                        })
                      }
                    />
                    <Label htmlFor="collect-damage" className="font-medium">
                      Collect Damage Payment Now
                    </Label>
                  </div>
                </div>

                {form.collectDamagePayment && (
                  <div className="space-y-2 mt-3">
                    <Label>Amount to Collect</Label>
                    <Input
                      type="number"
                      value={form.damagePaymentAmount}
                      onChange={(e) =>
                        updateTotals({ damagePaymentAmount: parseFloat(e.target.value) || 0 })
                      }
                    />
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Fuel Charges */}
      {hasFuelCharge && (
        <Card className="border-amber-300 bg-amber-50/50">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Fuel className="h-4 w-4 text-amber-600" />
              Fuel Charges
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Pickup Fuel Level</span>
                <span className="capitalize">{pickupFuelLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Return Fuel Level</span>
                <span className="capitalize">{returnFuelLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Difference</span>
                <span>{fuelDifferenceEighths} × 1/8 tank</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Price per 1/8</span>
                <span>{formatCurrency(fuelPricePerEighth)}</span>
              </div>
              <Separator />
              <div className="flex justify-between font-medium">
                <span>Total Fuel Cost</span>
                <span>{formatCurrency(fuelCharge)}</span>
              </div>
              {form.applyDepositToFuel && form.depositAppliedToFuel > 0 && (
                <div className="flex justify-between text-green-600">
                  <span>Deposit Applied</span>
                  <span>-{formatCurrency(form.depositAppliedToFuel)}</span>
                </div>
              )}
              {remainingFuelCost > 0 && form.applyDepositToFuel && (
                <div className="flex justify-between font-bold text-amber-600">
                  <span>Remaining to Collect</span>
                  <span>{formatCurrency(remainingFuelCost)}</span>
                </div>
              )}
            </div>

            {/* Apply deposit to fuel toggle */}
            {hasDeposit && remainingDepositAfterDamages > 0 && (
              <div className="pt-2 border-t">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Switch
                      id="apply-deposit-fuel"
                      checked={form.applyDepositToFuel}
                      onCheckedChange={(checked) => {
                        const fuelApplied = checked ? Math.min(remainingDepositAfterDamages, fuelCharge) : 0;
                        const remAfterFuel = Math.max(0, remainingDepositAfterDamages - fuelApplied);
                        const extApplied = form.applyDepositToExtras ? Math.min(remAfterFuel, totalExtraCharges) : 0;
                        const remFuel = Math.max(0, fuelCharge - fuelApplied);
                        updateTotals({
                          applyDepositToFuel: checked,
                          depositAppliedToFuel: fuelApplied,
                          depositAppliedToExtras: extApplied,
                          refundDeposit: (depositReceived - depositApplied - fuelApplied - extApplied) > 0,
                          depositRefundAmount: Math.max(0, depositReceived - depositApplied - fuelApplied - extApplied),
                          collectFuelPayment: remFuel > 0,
                          fuelPaymentAmount: remFuel,
                          collectExtraPayment: totalExtraCharges > extApplied,
                          extraPaymentAmount: Math.max(0, totalExtraCharges - extApplied),
                        });
                      }}
                    />
                    <Label htmlFor="apply-deposit-fuel" className="font-medium">
                      Apply deposit to fuel charges
                    </Label>
                  </div>
                  {form.applyDepositToFuel && (
                    <span className="text-sm text-green-600 font-medium">
                      {formatCurrency(fuelDepositApplied)}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Collect fuel payment toggle */}
            {remainingFuelCost > 0 && (
              <div className="pt-2 border-t">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Switch
                      id="collect-fuel"
                      checked={form.collectFuelPayment}
                      onCheckedChange={(checked) =>
                        updateTotals({
                          collectFuelPayment: checked,
                          fuelPaymentAmount: checked ? remainingFuelCost : 0,
                        })
                      }
                    />
                    <Label htmlFor="collect-fuel" className="font-medium">
                      Collect Fuel Payment Now
                    </Label>
                  </div>
                </div>

                {form.collectFuelPayment && (
                  <div className="space-y-2 mt-3">
                    <Label>Amount to Collect</Label>
                    <Input
                      type="number"
                      value={form.fuelPaymentAmount}
                      onChange={(e) =>
                        updateTotals({ fuelPaymentAmount: parseFloat(e.target.value) || 0 })
                      }
                    />
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Extra Charges */}
      <Card className="border-muted">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Plus className="h-4 w-4" />
            Extra Charges
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {form.extraCharges.length > 0 && (
            <div className="space-y-3">
              {form.extraCharges.map((charge) => (
                <div key={charge.id} className="flex items-start gap-2">
                  <div className="flex-1 space-y-1">
                    <Input
                      placeholder="Description (e.g. Cleaning fee)"
                      value={charge.description}
                      onChange={(e) => updateExtraCharge(charge.id, "description", e.target.value)}
                    />
                  </div>
                  <div className="w-28">
                    <Input
                      type="number"
                      placeholder="Amount"
                      value={charge.amount || ""}
                      onChange={(e) => updateExtraCharge(charge.id, "amount", parseFloat(e.target.value) || 0)}
                      min={0}
                      step="0.01"
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-10 w-10 text-destructive hover:text-destructive"
                    onClick={() => removeExtraCharge(charge.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              
              {totalExtraCharges > 0 && (
                <>
                  <Separator />
                  <div className="flex justify-between font-medium text-sm">
                    <span>Total Extra Charges</span>
                    <span>{formatCurrency(totalExtraCharges)}</span>
                  </div>
                  {form.applyDepositToExtras && extrasDepositApplied > 0 && (
                    <div className="flex justify-between text-green-600 text-sm">
                      <span>Deposit Applied</span>
                      <span>-{formatCurrency(extrasDepositApplied)}</span>
                    </div>
                  )}
                  {remainingExtraCost > 0 && form.applyDepositToExtras && (
                    <div className="flex justify-between font-bold text-amber-600 text-sm">
                      <span>Remaining to Collect</span>
                      <span>{formatCurrency(remainingExtraCost)}</span>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={addExtraCharge}
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Extra Charge
          </Button>

          {/* Apply deposit to extras toggle */}
          {hasDeposit && remainingDepositAfterFuel > 0 && totalExtraCharges > 0 && (
            <div className="pt-2 border-t">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Switch
                    id="apply-deposit-extras"
                    checked={form.applyDepositToExtras}
                    onCheckedChange={(checked) => {
                      const extApplied = checked ? Math.min(remainingDepositAfterFuel, totalExtraCharges) : 0;
                      const remExtra = Math.max(0, totalExtraCharges - extApplied);
                      updateTotals({
                        applyDepositToExtras: checked,
                        depositAppliedToExtras: extApplied,
                        refundDeposit: (depositReceived - depositApplied - fuelDepositApplied - extApplied) > 0,
                        depositRefundAmount: Math.max(0, depositReceived - depositApplied - fuelDepositApplied - extApplied),
                        collectExtraPayment: remExtra > 0,
                        extraPaymentAmount: remExtra,
                      });
                    }}
                  />
                  <Label htmlFor="apply-deposit-extras" className="font-medium">
                    Apply deposit to extra charges
                  </Label>
                </div>
                {form.applyDepositToExtras && (
                  <span className="text-sm text-green-600 font-medium">
                    {formatCurrency(extrasDepositApplied)}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Collect extra payment toggle */}
          {remainingExtraCost > 0 && (
            <div className="pt-2 border-t">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Switch
                    id="collect-extras"
                    checked={form.collectExtraPayment}
                    onCheckedChange={(checked) =>
                      updateTotals({
                        collectExtraPayment: checked,
                        extraPaymentAmount: checked ? remainingExtraCost : 0,
                      })
                    }
                  />
                  <Label htmlFor="collect-extras" className="font-medium">
                    Collect Extra Charges Now
                  </Label>
                </div>
              </div>

              {form.collectExtraPayment && (
                <div className="space-y-2 mt-3">
                  <Label>Amount to Collect</Label>
                  <Input
                    type="number"
                    value={form.extraPaymentAmount}
                    onChange={(e) =>
                      updateTotals({ extraPaymentAmount: parseFloat(e.target.value) || 0 })
                    }
                  />
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Payment Method */}
      {(totalCollectingNow > 0 || totalCustomerOwes > 0 || (form.refundDeposit && form.depositRefundAmount > 0)) && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <CreditCard className="h-4 w-4" />
              Payment Method
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Select
              value={form.paymentMethod}
              onValueChange={(value) => updateTotals({ paymentMethod: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select payment method" />
              </SelectTrigger>
              <SelectContent>
                {enabledMethods.includes("cash") && (
                  <SelectItem value="cash">
                    <div className="flex items-center gap-2">
                      <DollarSign className="h-4 w-4" />
                      Cash
                    </div>
                  </SelectItem>
                )}
                {enabledMethods.includes("card") && (
                  <SelectItem value="card">
                    <div className="flex items-center gap-2">
                      <CreditCard className="h-4 w-4" />
                      Card
                    </div>
                  </SelectItem>
                )}
                {enabledMethods.includes("bank_transfer") && (
                  <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                )}
                {enabledMethods.includes("stripe") && (
                  <SelectItem value="stripe">
                    <div className="flex items-center gap-2">
                      <Zap className="h-4 w-4" />
                      Stripe (Online)
                    </div>
                  </SelectItem>
                )}
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>

            {/* Surcharge Preview */}
            {(() => {
              const sc = form.paymentMethod ? surcharges[form.paymentMethod] : null;
              if (!sc || !sc.percentage || sc.percentage <= 0) return null;
              const grossCharges = remainingRental + totalDamageCost + fuelCharge + totalExtraCharges;
              const surchargeAmt = Math.round(grossCharges * (sc.percentage / 100) * 100) / 100;
              return (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 dark:bg-amber-950/20 dark:border-amber-800">
                  <Percent className="h-4 w-4 text-amber-600 shrink-0" />
                  <div className="flex-1 text-sm">
                    <p className="font-medium text-amber-800 dark:text-amber-200">
                      {sc.label || `${form.paymentMethod} surcharge`} ({sc.percentage}%): {formatCurrency(surchargeAmt)}
                    </p>
                    <p className="text-amber-600 dark:text-amber-400">
                      New total: {formatCurrency(grossCharges + surchargeAmt)}
                    </p>
                  </div>
                </div>
              );
            })()}

            {form.paymentMethod === "stripe" && totalCollectingNow > 0 && (
              <Button
                variant="outline"
                className="w-full"
                onClick={async () => {
                  setCreatingCheckout(true);
                  try {
                    const { data, error } = await supabase.functions.invoke("stripe-connect-checkout", {
                      body: {
                        tenantId,
                        reservationId: reservation.id,
                        amount: totalCollectingNow,
                        type: "settlement",
                        customerEmail: (reservation as any).clients?.email,
                      },
                    });
                    if (error) throw error;
                    if (data?.url) {
                      window.open(data.url, "_blank");
                      toast.success("Stripe checkout opened in a new tab");
                    }
                  } catch (err: any) {
                    console.error("Stripe checkout error:", err);
                    toast.error(err.message || "Failed to create Stripe checkout");
                  } finally {
                    setCreatingCheckout(false);
                  }
                }}
                disabled={creatingCheckout}
              >
                {creatingCheckout ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ExternalLink className="h-4 w-4 mr-2" />}
                Open Stripe Checkout ({formatCurrency(totalCollectingNow)})
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Final Summary */}
      <Card className="border-primary">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Transaction Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 text-sm">
            {(() => {
              const taxRateVal = parseFloat(settings.find((s) => s.key === "tax_rate")?.value || "0");
              const ritVal = settings.find((s) => s.key === "rates_include_tax")?.value === "true";
              const showInclBreakdown = ritVal && taxRateVal > 0 ? taxRateVal : 0;
              
              const getExTax = (amt: number) => showInclBreakdown ? extractTaxFromInclusive(amt, showInclBreakdown).exTax : amt;
              
              const grossTotal = remainingRental + totalDamageCost + fuelCharge + totalExtraCharges;
              const inclusiveInfo = showInclBreakdown ? extractTaxFromInclusive(grossTotal, showInclBreakdown) : null;
              
              return (
                <>
                  {remainingRental > 0 && (
                    <div className="flex justify-between">
                      <span>Rental Balance{!form.collectRemainingRental ? " (deferred)" : ""}</span>
                      <span className={form.collectRemainingRental ? "text-green-600" : "text-muted-foreground"}>
                        +{formatCurrency(getExTax(remainingRental))}
                      </span>
                    </div>
                  )}
                  {remainingDamageCost > 0 && (
                    <div className="flex justify-between">
                      <span>Damage Charges{!form.collectDamagePayment ? " (deferred)" : ""}</span>
                      <span className={form.collectDamagePayment ? "text-green-600" : "text-muted-foreground"}>
                        +{formatCurrency(getExTax(remainingDamageCost))}
                      </span>
                    </div>
                  )}
                  {remainingFuelCost > 0 && (
                    <div className="flex justify-between">
                      <span>Fuel Charges{!form.collectFuelPayment ? " (deferred)" : ""}</span>
                      <span className={form.collectFuelPayment ? "text-green-600" : "text-muted-foreground"}>
                        +{formatCurrency(getExTax(remainingFuelCost))}
                      </span>
                    </div>
                  )}
                  {remainingExtraCost > 0 && (
                    <div className="flex justify-between">
                      <span>Extra Charges{!form.collectExtraPayment ? " (deferred)" : ""}</span>
                      <span className={form.collectExtraPayment ? "text-green-600" : "text-muted-foreground"}>
                        +{formatCurrency(getExTax(remainingExtraCost))}
                      </span>
                    </div>
                  )}
                  {showInclBreakdown && inclusiveInfo && grossTotal > 0 && (
                    <>
                      <div className="flex justify-between text-sm font-medium">
                        <span>Subtotal (excl. tax)</span>
                        <span>{formatCurrency(inclusiveInfo.exTax)}</span>
                      </div>
                      <div className="flex justify-between text-sm text-muted-foreground">
                        <span>Tax ({showInclBreakdown}%)</span>
                        <span>{formatCurrency(inclusiveInfo.tax)}</span>
                      </div>
                    </>
                  )}
                </>
              );
            })()}
            {form.applyDepositToDamages && form.depositAppliedAmount > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span>Deposit Applied to Damages</span>
                <span>{formatCurrency(form.depositAppliedAmount)}</span>
              </div>
            )}
            {form.applyDepositToFuel && form.depositAppliedToFuel > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span>Deposit Applied to Fuel</span>
                <span>{formatCurrency(form.depositAppliedToFuel)}</span>
              </div>
            )}
            {form.applyDepositToExtras && extrasDepositApplied > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span>Deposit Applied to Extras</span>
                <span>{formatCurrency(extrasDepositApplied)}</span>
              </div>
            )}
            {/* Gross total charges line */}
            <div className="flex justify-between text-sm font-medium">
              <span>Total Charges</span>
              <span>{formatCurrency(remainingRental + totalDamageCost + fuelCharge + totalExtraCharges)}</span>
            </div>
            {/* Show deposit deduction if any deposit was applied to charges */}
            {(depositApplied + fuelDepositApplied + extrasDepositApplied) > 0 && (
              <div className="flex justify-between text-sm text-muted-foreground">
                <span>Deposit Applied</span>
                <span>-{formatCurrency(depositApplied + fuelDepositApplied + extrasDepositApplied)}</span>
              </div>
            )}
            <Separator />
            {(() => {
              const collectingNow = 
                (form.collectRemainingRental ? form.remainingRentalAmount : 0) +
                (form.collectDamagePayment ? form.damagePaymentAmount : 0) +
                (form.collectFuelPayment ? form.fuelPaymentAmount : 0) +
                (form.collectExtraPayment ? form.extraPaymentAmount : 0);
              const deferredAmount = 
                (!form.collectRemainingRental ? remainingRental : 0) +
                (!form.collectDamagePayment ? remainingDamageCost : 0) +
                (!form.collectFuelPayment ? remainingFuelCost : 0) +
                (!form.collectExtraPayment ? remainingExtraCost : 0);
              return (
                <>
                  <div className="flex justify-between font-bold text-lg">
                    <span>Collecting Now</span>
                    <span className="text-green-600">
                      {formatCurrency(collectingNow)}
                    </span>
                  </div>
                  {deferredAmount > 0 && (
                    <div className="flex justify-between text-sm text-amber-600 font-medium">
                      <span>Deferred (to collect later)</span>
                      <span>{formatCurrency(deferredAmount)}</span>
                    </div>
                  )}
                </>
              );
            })()}
            {form.refundDeposit && form.depositRefundAmount > 0 && (
              <div className="flex justify-between text-sm font-medium text-destructive">
                <span>Deposit to Refund (separately)</span>
                <span>-{formatCurrency(form.depositRefundAmount)}</span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
