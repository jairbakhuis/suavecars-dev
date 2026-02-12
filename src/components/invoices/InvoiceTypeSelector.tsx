import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Receipt, AlertTriangle } from "lucide-react";
import { InvoiceType } from "@/hooks/use-invoices";

interface InvoiceTypeSelectorProps {
  value: InvoiceType;
  onChange: (value: InvoiceType) => void;
  hasDamages: boolean;
  damageCount: number;
  estimatedDamageCost: number;
}

export function InvoiceTypeSelector({
  value,
  onChange,
  hasDamages,
  damageCount,
  estimatedDamageCost,
}: InvoiceTypeSelectorProps) {
  return (
    <div className="space-y-3">
      <Label className="text-sm font-medium">Invoice Type</Label>
      <RadioGroup
        value={value}
        onValueChange={(v) => onChange(v as InvoiceType)}
        className="grid gap-3"
      >
        <div
          className={`flex items-center space-x-3 rounded-lg border p-4 cursor-pointer transition-colors ${
            value === "rental" ? "border-primary bg-primary/5" : "hover:bg-muted/50"
          }`}
          onClick={() => onChange("rental")}
        >
          <RadioGroupItem value="rental" id="rental" />
          <div className="flex-1">
            <Label htmlFor="rental" className="flex items-center gap-2 cursor-pointer">
              <Receipt className="h-4 w-4" />
              Rental Invoice
            </Label>
            <p className="text-sm text-muted-foreground mt-1">
              Standard invoice for the rental period
            </p>
          </div>
        </div>

        <div
          className={`flex items-center space-x-3 rounded-lg border p-4 cursor-pointer transition-colors ${
            !hasDamages ? "opacity-50 cursor-not-allowed" : ""
          } ${value === "damage" ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}
          onClick={() => hasDamages && onChange("damage")}
        >
          <RadioGroupItem value="damage" id="damage" disabled={!hasDamages} />
          <div className="flex-1">
            <Label
              htmlFor="damage"
              className={`flex items-center gap-2 ${!hasDamages ? "cursor-not-allowed" : "cursor-pointer"}`}
            >
              <AlertTriangle className="h-4 w-4 text-destructive" />
              Damage Invoice
              {hasDamages && (
                <Badge variant="destructive" className="ml-2">
                  {damageCount} damage{damageCount !== 1 ? "s" : ""} - $
                  {estimatedDamageCost.toFixed(2)}
                </Badge>
              )}
            </Label>
            <p className="text-sm text-muted-foreground mt-1">
              {hasDamages
                ? "Invoice for vehicle damages with deposit deduction"
                : "No damages recorded at return for this reservation"}
            </p>
          </div>
        </div>
      </RadioGroup>
    </div>
  );
}
