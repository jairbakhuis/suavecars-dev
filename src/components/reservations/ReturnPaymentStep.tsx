import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { DollarSign, CreditCard, AlertTriangle, Check, Receipt, Minus, Fuel } from "lucide-react";
import { Reservation } from "@/hooks/use-reservations";
import { Invoice } from "@/hooks/use-invoices";
import { useCurrency } from "@/hooks/use-currency";
import { DamageMarker } from "./VehicleDamageDiagram";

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
  form,
  onChange,
}: ReturnPaymentStepProps) {
  const { format: formatCurrency } = useCurrency();
  const totalRental = reservation.total_amount || 0;
  const amountPaid = rentalInvoice?.amount_paid || 0;
  const remainingRental = Math.max(0, totalRental - amountPaid);
  
  // Calculate total damage costs
  const totalDamageCost = damageMarkers.reduce((sum, d) => sum + (d.repair_cost || 0), 0);
  
  // Calculate net amounts - ensure deposit is never double-counted
  const depositApplied = form.applyDepositToDamages ? Math.min(form.depositAppliedAmount, depositReceived, totalDamageCost) : 0;
  const remainingDepositAfterDamages = Math.max(0, depositReceived - depositApplied);
  const remainingDamageCost = Math.max(0, totalDamageCost - depositApplied);
  
  const fuelDepositApplied = form.applyDepositToFuel ? Math.min(form.depositAppliedToFuel, remainingDepositAfterDamages, fuelCharge) : 0;
  const remainingDepositAfterAll = Math.max(0, remainingDepositAfterDamages - fuelDepositApplied);
  const remainingFuelCost = Math.max(0, fuelCharge - fuelDepositApplied);

  // Total actually being collected in cash now (based on "collect now" toggles)
  const totalCollectingNow = 
    (form.collectRemainingRental ? form.remainingRentalAmount : 0) +
    (form.collectDamagePayment ? form.damagePaymentAmount : 0) +
    (form.collectFuelPayment ? form.fuelPaymentAmount : 0);

  // Total customer obligation (always includes all charges regardless of collect toggles)
  const totalCustomerOwes = remainingRental + remainingDamageCost + remainingFuelCost;
  
  const updateTotals = (updates: Partial<ReturnPaymentFormData>) => {
    const newForm = { ...form, ...updates };
    
    // Recalculate cascading deposit allocation
    const dmgApplied = newForm.applyDepositToDamages ? Math.min(newForm.depositAppliedAmount, depositReceived, totalDamageCost) : 0;
    const remainingAfterDmg = Math.max(0, depositReceived - dmgApplied);
    const fuelApplied = newForm.applyDepositToFuel ? Math.min(newForm.depositAppliedToFuel, remainingAfterDmg, fuelCharge) : 0;
    const remainingAfterAll = Math.max(0, remainingAfterDmg - fuelApplied);
    
    // Correct the deposit amounts to prevent double-counting
    newForm.depositAppliedAmount = dmgApplied;
    newForm.depositAppliedToFuel = fuelApplied;
    
    // Update refund amount based on actual remaining deposit
    if (newForm.refundDeposit) {
      newForm.depositRefundAmount = remainingAfterAll;
    }
    
    // Update remaining amounts to collect
    const remDmg = Math.max(0, totalDamageCost - dmgApplied);
    const remFuel = Math.max(0, fuelCharge - fuelApplied);
    if (newForm.collectDamagePayment) newForm.damagePaymentAmount = remDmg;
    if (newForm.collectFuelPayment) newForm.fuelPaymentAmount = remFuel;
    
    const toCollect = 
      (newForm.collectRemainingRental ? newForm.remainingRentalAmount : 0) +
      (newForm.collectDamagePayment ? newForm.damagePaymentAmount : 0) +
      (newForm.collectFuelPayment ? newForm.fuelPaymentAmount : 0);
    // Note: totalCollected in form tracks cash collected; net display uses totalCustomerOwes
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
            {hasFuelCharge && (
              <div className="flex justify-between font-medium text-amber-600">
                <span>Fuel Charges ({fuelDifferenceEighths} × 1/8 tank)</span>
                <span>{formatCurrency(fuelCharge)}</span>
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
                        // Don't auto-apply deposit to fuel — keep fuel toggle independent
                        const fuelApplied = form.applyDepositToFuel ? Math.min(remainAfterDmg, fuelCharge) : 0;
                        updateTotals({
                          applyDepositToDamages: checked,
                          depositAppliedAmount: dmgApplied,
                          depositAppliedToFuel: fuelApplied,
                          refundDeposit: (dmgApplied + fuelApplied) < depositReceived,
                          depositRefundAmount: Math.max(0, depositReceived - dmgApplied - fuelApplied),
                          collectDamagePayment: totalDamageCost > dmgApplied,
                          damagePaymentAmount: Math.max(0, totalDamageCost - dmgApplied),
                          collectFuelPayment: fuelCharge > fuelApplied,
                          fuelPaymentAmount: Math.max(0, fuelCharge - fuelApplied),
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

            {/* Apply deposit to fuel toggle — only show when there's remaining deposit after damages */}
            {hasDeposit && remainingDepositAfterDamages > 0 && (
              <div className="pt-2 border-t">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Switch
                      id="apply-deposit-fuel"
                      checked={form.applyDepositToFuel}
                      onCheckedChange={(checked) => {
                        const fuelApplied = checked ? Math.min(remainingDepositAfterDamages, fuelCharge) : 0;
                        const remFuel = Math.max(0, fuelCharge - fuelApplied);
                        updateTotals({
                          applyDepositToFuel: checked,
                          depositAppliedToFuel: fuelApplied,
                          refundDeposit: (depositReceived - depositApplied - fuelApplied) > 0,
                          depositRefundAmount: Math.max(0, depositReceived - depositApplied - fuelApplied),
                          collectFuelPayment: remFuel > 0,
                          fuelPaymentAmount: remFuel,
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

      {/* Payment Method */}
      {(totalCollectingNow > 0 || totalCustomerOwes > 0 || (form.refundDeposit && form.depositRefundAmount > 0)) && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <CreditCard className="h-4 w-4" />
              Payment Method
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Select
              value={form.paymentMethod}
              onValueChange={(value) => updateTotals({ paymentMethod: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select payment method" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">
                  <div className="flex items-center gap-2">
                    <DollarSign className="h-4 w-4" />
                    Cash
                  </div>
                </SelectItem>
                <SelectItem value="card">
                  <div className="flex items-center gap-2">
                    <CreditCard className="h-4 w-4" />
                    Card
                  </div>
                </SelectItem>
                <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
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
            {remainingRental > 0 && (
              <div className="flex justify-between">
                <span>Rental Balance{!form.collectRemainingRental ? " (deferred)" : ""}</span>
                <span className={form.collectRemainingRental ? "text-green-600" : "text-muted-foreground"}>
                  +{formatCurrency(remainingRental)}
                </span>
              </div>
            )}
            {remainingDamageCost > 0 && (
              <div className="flex justify-between">
                <span>Damage Charges{!form.collectDamagePayment ? " (deferred)" : ""}</span>
                <span className={form.collectDamagePayment ? "text-green-600" : "text-muted-foreground"}>
                  +{formatCurrency(remainingDamageCost)}
                </span>
              </div>
            )}
            {remainingFuelCost > 0 && (
              <div className="flex justify-between">
                <span>Fuel Charges{!form.collectFuelPayment ? " (deferred)" : ""}</span>
                <span className={form.collectFuelPayment ? "text-green-600" : "text-muted-foreground"}>
                  +{formatCurrency(remainingFuelCost)}
                </span>
              </div>
            )}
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
            {form.refundDeposit && form.depositRefundAmount > 0 && (
              <div className="flex justify-between">
                <span>Refund: Deposit</span>
                <span className="text-destructive">-{formatCurrency(form.depositRefundAmount)}</span>
              </div>
            )}
            <Separator />
            <div className="flex justify-between font-bold text-lg">
              <span>Net to Collect</span>
              <span className={totalCustomerOwes - (form.refundDeposit ? form.depositRefundAmount : 0) >= 0 ? "text-green-600" : "text-destructive"}>
                {formatCurrency(totalCustomerOwes - (form.refundDeposit ? form.depositRefundAmount : 0))}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
