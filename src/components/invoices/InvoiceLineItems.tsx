import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Plus, Trash2 } from "lucide-react";
import { useCurrency } from "@/hooks/use-currency";

export interface InvoiceLineItem {
  id: string;
  description: string;
  amount: number;
}

interface InvoiceLineItemsProps {
  items: InvoiceLineItem[];
  onChange: (items: InvoiceLineItem[]) => void;
  taxAmount: number;
  onTaxChange: (tax: number) => void;
  discountAmount: number;
  onDiscountChange: (discount: number) => void;
}

export function InvoiceLineItems({
  items,
  onChange,
  taxAmount,
  onTaxChange,
  discountAmount,
  onDiscountChange,
}: InvoiceLineItemsProps) {
  const { format: formatCurrency } = useCurrency();

  const addLine = () => {
    onChange([...items, { id: crypto.randomUUID(), description: "", amount: 0 }]);
  };

  const updateLine = (id: string, field: keyof InvoiceLineItem, value: string | number) => {
    onChange(items.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
  };

  const removeLine = (id: string) => {
    onChange(items.filter((item) => item.id !== id));
  };

  const subtotal = items.reduce((sum, item) => sum + (item.amount || 0), 0);
  const total = subtotal + taxAmount - discountAmount;

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <Label className="text-sm font-medium">Line Items</Label>
        {items.map((item, index) => (
          <div key={item.id} className="flex items-start gap-2">
            <div className="flex-1 space-y-1">
              {index === 0 && <span className="text-xs text-muted-foreground">Description</span>}
              <Input
                placeholder="e.g. Rental fee, Fuel charge..."
                value={item.description}
                onChange={(e) => updateLine(item.id, "description", e.target.value)}
              />
            </div>
            <div className="w-28 space-y-1">
              {index === 0 && <span className="text-xs text-muted-foreground">Amount</span>}
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={item.amount || ""}
                onChange={(e) => updateLine(item.id, "amount", parseFloat(e.target.value) || 0)}
              />
            </div>
            <div className="pt-0">
              {index === 0 && <span className="text-xs text-muted-foreground invisible block">X</span>}
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-destructive"
                onClick={() => removeLine(item.id)}
                disabled={items.length === 1}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
        <Button variant="outline" size="sm" onClick={addLine} className="w-full">
          <Plus className="mr-1 h-3 w-3" /> Add Line
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Tax</Label>
          <Input
            type="number"
            min="0"
            step="0.01"
            value={taxAmount || ""}
            onChange={(e) => onTaxChange(parseFloat(e.target.value) || 0)}
          />
        </div>
        <div className="space-y-2">
          <Label>Discount</Label>
          <Input
            type="number"
            min="0"
            step="0.01"
            value={discountAmount || ""}
            onChange={(e) => onDiscountChange(parseFloat(e.target.value) || 0)}
          />
        </div>
      </div>

      <div className="rounded-lg bg-muted p-4 space-y-1 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Subtotal ({items.length} items)</span>
          <span>{formatCurrency(subtotal)}</span>
        </div>
        {taxAmount > 0 && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">Tax</span>
            <span>{formatCurrency(taxAmount)}</span>
          </div>
        )}
        {discountAmount > 0 && (
          <div className="flex justify-between text-green-600">
            <span>Discount</span>
            <span>-{formatCurrency(discountAmount)}</span>
          </div>
        )}
        <Separator className="my-1" />
        <div className="flex items-center justify-between">
          <span className="font-medium">Total Amount</span>
          <span className="text-xl font-bold">{formatCurrency(Math.max(0, total))}</span>
        </div>
      </div>
    </div>
  );
}
