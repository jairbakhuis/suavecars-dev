import { useTranslation } from "react-i18next";
import { MapPin } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface SelfPickupAddress {
  label: string;
  address: string;
}

interface SelfPickupAddressSelectorProps {
  addresses: SelfPickupAddress[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export function SelfPickupAddressSelector({
  addresses,
  value,
  onChange,
  className,
}: SelfPickupAddressSelectorProps) {
  const { t } = useTranslation();

  if (addresses.length === 0) return null;

  if (addresses.length === 1) {
    return (
      <div className={`flex items-center gap-2 text-sm text-muted-foreground ${className || ""}`}>
        <MapPin className="h-3.5 w-3.5 shrink-0" />
        <span>{addresses[0].label ? `${addresses[0].label} — ${addresses[0].address}` : addresses[0].address}</span>
      </div>
    );
  }

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={className}>
        <SelectValue placeholder={t("booking.selfPickup.selectAddress", "Select pickup address")} />
      </SelectTrigger>
      <SelectContent>
        {addresses.map((addr, idx) => (
          <SelectItem key={idx} value={addr.address}>
            {addr.label ? `${addr.label} — ${addr.address}` : addr.address}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
