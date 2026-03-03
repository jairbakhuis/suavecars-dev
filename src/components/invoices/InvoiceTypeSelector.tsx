import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Receipt, AlertTriangle, Fuel } from "lucide-react";
import { InvoiceType } from "@/hooks/use-invoices";

interface InvoiceTypeSelectorProps {
  value: InvoiceType;
  onChange: (value: InvoiceType) => void;
  hasDamages?: boolean;
  damageCount?: number;
  estimatedDamageCost?: number;
}

export function InvoiceTypeSelector({
  value,
  onChange,
  hasDamages = false,
  damageCount = 0,
  estimatedDamageCost = 0,
}: InvoiceTypeSelectorProps) {
  const types = [
    {
      value: "rental" as InvoiceType,
      label: "Rental Invoice",
      description: "Standard invoice for the rental period",
      icon: <Receipt className="h-4 w-4" />,
      disabled: false,
    },
    {
      value: "damage" as InvoiceType,
      label: "Damage Invoice",
      description: hasDamages
        ? "Invoice for vehicle damages with deposit deduction"
        : "Invoice for vehicle damage charges",
      icon: <AlertTriangle className="h-4 w-4 text-destructive" />,
      disabled: false,
      badge: hasDamages ? (
        <Badge variant="destructive" className="ml-2">
          {damageCount} damage{damageCount !== 1 ? "s" : ""} -{" "}
          {estimatedDamageCost.toFixed(2)}
        </Badge>
      ) : null,
    },
    {
      value: "fuel" as InvoiceType,
      label: "Fuel Invoice",
      description: "Invoice for fuel charges",
      icon: <Fuel className="h-4 w-4 text-amber-600" />,
      disabled: false,
    },
  ];

  return (
    <div className="space-y-3">
      <Label className="text-sm font-medium">Invoice Type</Label>
      <RadioGroup
        value={value}
        onValueChange={(v) => onChange(v as InvoiceType)}
        className="grid gap-3"
      >
        {types.map((type) => (
          <div
            key={type.value}
            className={`flex items-center space-x-3 rounded-lg border p-4 cursor-pointer transition-colors ${
              type.disabled ? "opacity-50 cursor-not-allowed" : ""
            } ${value === type.value ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}
            onClick={() => !type.disabled && onChange(type.value)}
          >
            <RadioGroupItem value={type.value} id={type.value} disabled={type.disabled} />
            <div className="flex-1">
              <Label
                htmlFor={type.value}
                className={`flex items-center gap-2 ${type.disabled ? "cursor-not-allowed" : "cursor-pointer"}`}
              >
                {type.icon}
                {type.label}
                {type.badge}
              </Label>
              <p className="text-sm text-muted-foreground mt-1">{type.description}</p>
            </div>
          </div>
        ))}
      </RadioGroup>
    </div>
  );
}
