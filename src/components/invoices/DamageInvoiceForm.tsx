import { useState } from "react";
import { calculateTax } from "@/lib/pricing-utils";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { DamageReport } from "@/hooks/use-damage-reports";
import { useCurrency } from "@/hooks/use-currency";
import { useBusinessSettings } from "@/hooks/use-settings";
import { AlertTriangle, DollarSign, ArrowDown } from "lucide-react";

interface DamageInvoiceFormProps {
  damages: DamageReport[];
  depositAmount: number;
  onValuesChange: (values: {
    damages: { id: string; repair_cost: number }[];
    depositReceived: boolean;
    depositAmount: number;
    totalDamages: number;
    depositApplied: number;
    amountDue: number;
    refundAmount: number;
  }) => void;
}

export function DamageInvoiceForm({
  damages,
  depositAmount: initialDepositAmount,
  onValuesChange,
}: DamageInvoiceFormProps) {
  const { format: formatCurrency } = useCurrency();
  const { data: settings = [] } = useBusinessSettings();
  const taxRate = parseFloat(settings.find((s) => s.key === "tax_rate")?.value || "0");
  const ratesIncludeTax = settings.find((s) => s.key === "rates_include_tax")?.value === "true";

  const [damageCosts, setDamageCosts] = useState<{ id: string; repair_cost: number }[]>(
    damages.map((d) => ({ id: d.id, repair_cost: d.repair_cost || 0 }))
  );
  const [depositReceived, setDepositReceived] = useState(false);
  const [depositAmount, setDepositAmount] = useState(initialDepositAmount);

  const totalDamages = damageCosts.reduce((sum, d) => sum + d.repair_cost, 0);
  const depositApplied = depositReceived ? Math.min(depositAmount, totalDamages) : 0;
  const subtotalAfterDeposit = Math.max(0, totalDamages - depositApplied);
  const taxResult = calculateTax(subtotalAfterDeposit, taxRate, ratesIncludeTax);
  const taxAmount = taxResult.taxAmount;
  const amountDue = taxResult.total;
  const refundAmount = depositReceived ? Math.max(0, depositAmount - totalDamages) : 0;

  const calcAmountDue = (subtotalAfterDep: number) => {
    const result = calculateTax(subtotalAfterDep, taxRate, ratesIncludeTax);
    return result.total;
  };

  const updateCost = (id: string, cost: number) => {
    const updated = damageCosts.map((d) =>
      d.id === id ? { ...d, repair_cost: cost } : d
    );
    setDamageCosts(updated);
    const newTotal = updated.reduce((sum, d) => sum + d.repair_cost, 0);
    const newDepositApplied = depositReceived ? Math.min(depositAmount, newTotal) : 0;
    const newSubAfterDep = Math.max(0, newTotal - newDepositApplied);
    onValuesChange({
      damages: updated,
      depositReceived,
      depositAmount,
      totalDamages: newTotal,
      depositApplied: newDepositApplied,
      amountDue: calcAmountDue(newSubAfterDep),
      refundAmount: depositReceived ? Math.max(0, depositAmount - newTotal) : 0,
    });
  };

  const handleDepositToggle = (checked: boolean) => {
    setDepositReceived(checked);
    const newDepositApplied = checked ? Math.min(depositAmount, totalDamages) : 0;
    const newSubAfterDep = Math.max(0, totalDamages - newDepositApplied);
    onValuesChange({
      damages: damageCosts,
      depositReceived: checked,
      depositAmount,
      totalDamages,
      depositApplied: newDepositApplied,
      amountDue: calcAmountDue(newSubAfterDep),
      refundAmount: checked ? Math.max(0, depositAmount - totalDamages) : 0,
    });
  };

  const handleDepositAmountChange = (amount: number) => {
    setDepositAmount(amount);
    const newDepositApplied = depositReceived ? Math.min(amount, totalDamages) : 0;
    const newSubAfterDep = Math.max(0, totalDamages - newDepositApplied);
    onValuesChange({
      damages: damageCosts,
      depositReceived,
      depositAmount: amount,
      totalDamages,
      depositApplied: newDepositApplied,
      amountDue: calcAmountDue(newSubAfterDep),
      refundAmount: depositReceived ? Math.max(0, amount - totalDamages) : 0,
    });
  };

  return (
    <div className="space-y-4">
      {/* Damages List */}
      <div className="space-y-3">
        <Label className="text-sm font-medium flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-destructive" />
          Damage Costs
        </Label>
        <div className="space-y-2">
          {damages.map((damage, index) => (
            <div
              key={damage.id}
              className="flex items-center justify-between gap-4 p-3 rounded-lg border bg-muted/30"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium capitalize">
                    {damage.damage_type.replace("_", " ")}
                  </span>
                  <StatusBadge variant={damage.severity} className="text-xs">
                    {damage.severity}
                  </StatusBadge>
                </div>
                <p className="text-xs text-muted-foreground truncate">
                  {damage.location_on_vehicle || "Unspecified location"}
                  {damage.description && ` - ${damage.description}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground"></span>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  className="w-24"
                  value={damageCosts.find((d) => d.id === damage.id)?.repair_cost || ""}
                  onChange={(e) =>
                    updateCost(damage.id, parseFloat(e.target.value) || 0)
                  }
                />
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-between items-center py-2 px-3 bg-destructive/10 rounded-lg">
          <span className="font-medium text-destructive">Total Damage Costs</span>
          <span className="font-bold text-destructive">{formatCurrency(totalDamages)}</span>
        </div>
      </div>

      <Separator />

      {/* Deposit Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label className="flex items-center gap-2">
            <DollarSign className="h-4 w-4" />
            Deposit Received?
          </Label>
          <Switch checked={depositReceived} onCheckedChange={handleDepositToggle} />
        </div>

        {depositReceived && (
          <div className="space-y-2">
            <Label className="text-sm">Deposit Amount</Label>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={depositAmount || ""}
              onChange={(e) =>
                handleDepositAmountChange(parseFloat(e.target.value) || 0)
              }
              placeholder="Enter deposit amount..."
            />
          </div>
        )}
      </div>

      <Separator />

      {/* Calculation Summary */}
      <Card className="bg-muted/50">
        <CardContent className="pt-4 space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Damage Costs</span>
            <span>{formatCurrency(totalDamages)}</span>
          </div>
          {depositReceived && (
            <>
              <div className="flex justify-between text-sm text-green-600">
                <span>Deposit Applied</span>
                <span className="flex items-center gap-1">
                  <ArrowDown className="h-3 w-3" />-{formatCurrency(depositApplied)}
                </span>
              </div>
              {refundAmount > 0 && (
                <div className="flex justify-between text-sm text-blue-600">
                  <span>Refund to Customer</span>
                  <span>{formatCurrency(refundAmount)}</span>
                </div>
              )}
            </>
          )}
          {taxRate > 0 && (
            <>
              <Separator className="my-2" />
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Subtotal</span>
                <span>{formatCurrency(subtotalAfterDeposit)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Tax ({taxRate}%)</span>
                <span>{formatCurrency(taxAmount)}</span>
              </div>
            </>
          )}
          <Separator className="my-2" />
          <div className="flex justify-between font-bold text-lg">
            <span>Amount Due</span>
            <span className={amountDue === 0 ? "text-green-600" : "text-destructive"}>
              {formatCurrency(amountDue)}
            </span>
          </div>
          {amountDue === 0 && depositReceived && (
            <p className="text-sm text-green-600 text-center mt-2">
              ✓ Deposit covers all damage costs
              {refundAmount > 0 && ` - ${formatCurrency(refundAmount)} to refund`}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
