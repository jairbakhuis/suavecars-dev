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
import { DollarSign, CreditCard, Receipt, Check } from "lucide-react";
import { Reservation } from "@/hooks/use-reservations";
import { useCurrency } from "@/hooks/use-currency";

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

export function PickupPaymentStep({
  reservation,
  form,
  onChange,
}: PickupPaymentStepProps) {
  const { format: formatCurrency } = useCurrency();
  const defaultDepositAmount = reservation.deposit_amount || 300;
  const totalAmount = reservation.total_amount || 0;

  return (
    <div className="space-y-4">
      {/* Deposit Section - Always visible */}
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
              <p className="text-2xl font-bold">${totalAmount.toLocaleString()}</p>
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

          {form.paymentReceived && (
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
            {form.depositReceived && form.depositAmount > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Security Deposit</span>
                <span>{formatCurrency(form.depositAmount)}</span>
              </div>
            )}
            <div className="border-t pt-2 flex justify-between font-medium">
              <span>Total Due</span>
              <span>{formatCurrency(totalAmount + (form.depositReceived ? form.depositAmount : 0))}</span>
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
                      totalAmount +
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
