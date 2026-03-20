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
import { DollarSign, CreditCard, Receipt, Check, Zap, ExternalLink, Loader2, Percent } from "lucide-react";
import { Reservation } from "@/hooks/use-reservations";
import { useCurrency } from "@/hooks/use-currency";
import { useTenant } from "@/contexts/TenantContext";
import { useBusinessSettings } from "@/hooks/use-settings";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { parsePaymentSurcharges } from "@/components/settings/PaymentSettingsTab";

export interface PaymentFormData {
  paymentReceived: boolean;
  paymentMethod: string;
  amountPaid: number;
  depositReceived: boolean;
  depositAmount: number;
}

interface PickupPaymentStepProps {
  reservation: Reservation;
  form: PaymentFormData;
  onChange: (form: PaymentFormData) => void;
}

const PAYMENT_METHOD_OPTIONS = [
  { value: "cash", label: "Cash", icon: DollarSign },
  { value: "card", label: "Card", icon: CreditCard },
  { value: "bank_transfer", label: "Bank Transfer", icon: null },
  { value: "stripe", label: "Stripe (Online)", icon: Zap },
  { value: "other", label: "Other", icon: null },
];

export function PickupPaymentStep({
  reservation,
  form,
  onChange,
}: PickupPaymentStepProps) {
  const { format: formatCurrency } = useCurrency();
  const { tenantId } = useTenant();
  const { data: settings = [] } = useBusinessSettings();
  const [creatingCheckout, setCreatingCheckout] = useState(false);
  const defaultDepositAmount = reservation.deposit_amount || 300;
  const totalAmount = reservation.total_amount || 0;

  // Parse enabled payment methods
  const enabledMethodsStr = settings.find((s) => s.key === "payment_methods_enabled")?.value;
  const enabledMethods: string[] = enabledMethodsStr
    ? (() => { try { return JSON.parse(enabledMethodsStr); } catch { return ["cash", "card", "bank_transfer"]; } })()
    : ["cash", "card", "bank_transfer"];

  // Parse surcharges
  const surcharges = useMemo(() => parsePaymentSurcharges(settings), [settings]);

  // Always include "other" as an option
  const availableMethods = PAYMENT_METHOD_OPTIONS.filter(
    (m) => enabledMethods.includes(m.value) || m.value === "other"
  );

  // Calculate surcharge for current method
  const currentSurcharge = useMemo(() => {
    if (!form.paymentReceived || !form.paymentMethod) return null;
    const config = surcharges[form.paymentMethod];
    if (!config || !config.percentage || config.percentage <= 0) return null;
    const surchargeAmount = Math.round(totalAmount * (config.percentage / 100) * 100) / 100;
    return {
      label: config.label || `${form.paymentMethod} surcharge`,
      percentage: config.percentage,
      amount: surchargeAmount,
    };
  }, [form.paymentReceived, form.paymentMethod, surcharges, totalAmount]);

  const handleStripeCheckout = async (amount: number, type: "deposit" | "rental") => {
    setCreatingCheckout(true);
    try {
      const { data, error } = await supabase.functions.invoke("stripe-connect-checkout", {
        body: {
          tenantId,
          reservationId: reservation.id,
          amount,
          type,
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
  };

  const isStripeSelected = form.paymentMethod === "stripe";
  const effectiveTotal = totalAmount + (currentSurcharge?.amount || 0);

  return (
    <div className="space-y-4">
      {/* Deposit Section */}
      <Card className="border-amber-200 bg-amber-50/50">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <DollarSign className="h-4 w-4 text-amber-600" />
            Security Deposit
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Switch
                id="deposit-received"
                checked={form.depositReceived}
                onCheckedChange={(checked) =>
                  onChange({
                    ...form,
                    depositReceived: checked,
                    depositAmount: checked ? (form.depositAmount || defaultDepositAmount) : 0,
                  })
                }
              />
              <Label htmlFor="deposit-received" className="font-medium">
                Deposit Received
              </Label>
            </div>
          </div>
          
          {form.depositReceived && (
            <div className="space-y-3 pt-2 border-t">
              <div className="space-y-2">
                <Label>Deposit Amount</Label>
                <Input
                  type="number"
                  value={form.depositAmount || ""}
                  onChange={(e) =>
                    onChange({ ...form, depositAmount: parseFloat(e.target.value) || 0 })
                  }
                  placeholder="Enter deposit amount"
                />
              </div>
              {isStripeSelected && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleStripeCheckout(form.depositAmount, "deposit")}
                  disabled={creatingCheckout || !form.depositAmount}
                >
                  {creatingCheckout ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <ExternalLink className="h-4 w-4 mr-1" />}
                  Send Stripe Payment Link (Deposit)
                </Button>
              )}
              <div className="flex items-center gap-2 text-green-600">
                <Check className="h-4 w-4" />
                <span className="text-sm">
                  Deposit of {formatCurrency(form.depositAmount)} marked as received
                </span>
              </div>
            </div>
          )}
          
          {!form.depositReceived && (
            <p className="text-sm text-muted-foreground">
              Toggle on if the client paid a security deposit
            </p>
          )}
        </CardContent>
      </Card>

      {/* Rental Payment Section */}
      <Card className="border-primary/50">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Receipt className="h-4 w-4" />
            Rental Payment
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Total Rental Amount</p>
              <p className="text-2xl font-bold">{formatCurrency(totalAmount)}</p>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="payment-received"
                checked={form.paymentReceived}
                onCheckedChange={(checked) =>
                  onChange({
                    ...form,
                    paymentReceived: checked,
                    amountPaid: checked ? totalAmount : 0,
                  })
                }
              />
              <Label htmlFor="payment-received" className="font-medium">
                Payment Received
              </Label>
            </div>
          </div>

          {form.paymentReceived && (
            <div className="grid grid-cols-2 gap-4 pt-2 border-t">
              <div className="space-y-2">
                <Label>Payment Method</Label>
                <Select
                  value={form.paymentMethod}
                  onValueChange={(value) => onChange({ ...form, paymentMethod: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select method" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableMethods.map((method) => (
                      <SelectItem key={method.value} value={method.value}>
                        <div className="flex items-center gap-2">
                          {method.icon && <method.icon className="h-4 w-4" />}
                          {method.label}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Amount Paid</Label>
                <Input
                  type="number"
                  value={form.amountPaid || ""}
                  onChange={(e) =>
                    onChange({ ...form, amountPaid: parseFloat(e.target.value) || 0 })
                  }
                  placeholder="0.00"
                />
              </div>
            </div>
          )}

          {/* Surcharge Preview */}
          {currentSurcharge && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 dark:bg-amber-950/20 dark:border-amber-800">
              <Percent className="h-4 w-4 text-amber-600 shrink-0" />
              <div className="flex-1 text-sm">
                <p className="font-medium text-amber-800 dark:text-amber-200">
                  {currentSurcharge.label} ({currentSurcharge.percentage}%): {formatCurrency(currentSurcharge.amount)}
                </p>
                <p className="text-amber-600 dark:text-amber-400">
                  New total: {formatCurrency(effectiveTotal)}
                </p>
              </div>
            </div>
          )}

          {form.paymentReceived && isStripeSelected && (
            <Button
              variant="outline"
              onClick={() => handleStripeCheckout(form.amountPaid, "rental")}
              disabled={creatingCheckout || !form.amountPaid}
              className="w-full"
            >
              {creatingCheckout ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ExternalLink className="h-4 w-4 mr-2" />}
              Open Stripe Checkout ({formatCurrency(form.amountPaid)})
            </Button>
          )}

          {form.paymentReceived && !isStripeSelected && (
            <div className="flex items-center gap-2 text-green-600">
              <Check className="h-4 w-4" />
              <span className="text-sm">
                Payment of {formatCurrency(form.amountPaid)} recorded via{" "}
                {form.paymentMethod || "unspecified method"}
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Summary */}
      <Card>
        <CardContent className="pt-4">
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Rental Total</span>
              <span>{formatCurrency(totalAmount)}</span>
            </div>
            {currentSurcharge && (
              <div className="flex justify-between text-amber-600">
                <span>{currentSurcharge.label} ({currentSurcharge.percentage}%)</span>
                <span>+{formatCurrency(currentSurcharge.amount)}</span>
              </div>
            )}
            {form.depositReceived && form.depositAmount > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Security Deposit</span>
                <span>{formatCurrency(form.depositAmount)}</span>
              </div>
            )}
            <div className="border-t pt-2 flex justify-between font-medium">
              <span>Total Due</span>
              <span>{formatCurrency(effectiveTotal + (form.depositReceived ? form.depositAmount : 0))}</span>
            </div>
            {(form.paymentReceived || form.depositReceived) && (
              <>
                <div className="flex justify-between text-green-600">
                  <span>Amount Received</span>
                  <span>
                    -{formatCurrency(
                      (form.paymentReceived ? form.amountPaid : 0) +
                      (form.depositReceived ? form.depositAmount : 0)
                    )}
                  </span>
                </div>
                <div className="border-t pt-2 flex justify-between font-bold">
                  <span>Remaining Balance</span>
                  <span>
                    {formatCurrency(Math.max(
                      0,
                      effectiveTotal +
                        (form.depositReceived ? form.depositAmount : 0) -
                        (form.paymentReceived ? form.amountPaid : 0) -
                        (form.depositReceived ? form.depositAmount : 0)
                    ))}
                  </span>
                </div>
              </>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
