import * as React from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const COUNTRY_CODES = [
  { code: "+599", flag: "🇨🇼", label: "Curaçao" },
  { code: "+1721", flag: "🇸🇽", label: "St. Maarten" },
  { code: "+297", flag: "🇦🇼", label: "Aruba" },
  { code: "+31", flag: "🇳🇱", label: "Netherlands" },
  { code: "+1", flag: "🇺🇸", label: "USA" },
  { code: "+44", flag: "🇬🇧", label: "UK" },
  { code: "+49", flag: "🇩🇪", label: "Germany" },
  { code: "+33", flag: "🇫🇷", label: "France" },
  { code: "+34", flag: "🇪🇸", label: "Spain" },
  { code: "+39", flag: "🇮🇹", label: "Italy" },
  { code: "+55", flag: "🇧🇷", label: "Brazil" },
  { code: "+57", flag: "🇨🇴", label: "Colombia" },
  { code: "+58", flag: "🇻🇪", label: "Venezuela" },
  { code: "+507", flag: "🇵🇦", label: "Panama" },
  { code: "+1868", flag: "🇹🇹", label: "Trinidad" },
  { code: "+1246", flag: "🇧🇧", label: "Barbados" },
  { code: "+1876", flag: "🇯🇲", label: "Jamaica" },
];

function parsePhoneValue(value: string): { countryCode: string; number: string } {
  if (!value) return { countryCode: "+599", number: "" };
  
  // Try to match against known country codes (longest first)
  const sorted = [...COUNTRY_CODES].sort((a, b) => b.code.length - a.code.length);
  const cleaned = value.replace(/\s/g, "");
  
  for (const cc of sorted) {
    if (cleaned.startsWith(cc.code)) {
      return { countryCode: cc.code, number: cleaned.slice(cc.code.length) };
    }
  }
  
  // If starts with +, try to extract
  if (cleaned.startsWith("+")) {
    return { countryCode: "+599", number: cleaned.replace(/^\+\d{1,4}/, "") };
  }
  
  return { countryCode: "+599", number: cleaned };
}

interface PhoneInputProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
}

export const PhoneInput = React.forwardRef<HTMLInputElement, PhoneInputProps>(
  ({ value, onChange, className, placeholder = "9 123 4567" }, ref) => {
    const parsed = parsePhoneValue(value);
    const [countryCode, setCountryCode] = React.useState(parsed.countryCode);
    const [number, setNumber] = React.useState(parsed.number);

    // Sync from external value changes
    React.useEffect(() => {
      const p = parsePhoneValue(value);
      setCountryCode(p.countryCode);
      setNumber(p.number);
    }, [value]);

    const handleCountryChange = (code: string) => {
      setCountryCode(code);
      onChange(`${code}${number}`);
    };

    const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value.replace(/[^\d\s]/g, "");
      setNumber(val);
      onChange(`${countryCode}${val.replace(/\s/g, "")}`);
    };

    const selectedCountry = COUNTRY_CODES.find(c => c.code === countryCode);

    return (
      <div className={cn("flex gap-2", className)}>
        <Select value={countryCode} onValueChange={handleCountryChange}>
          <SelectTrigger className="w-[130px] shrink-0">
            <SelectValue>
              {selectedCountry ? `${selectedCountry.flag} ${selectedCountry.code}` : countryCode}
            </SelectValue>
          </SelectTrigger>
          <SelectContent className="max-h-[300px]">
            {COUNTRY_CODES.map((cc) => (
              <SelectItem key={cc.code} value={cc.code}>
                {cc.flag} {cc.code} {cc.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          ref={ref}
          type="tel"
          value={number}
          onChange={handleNumberChange}
          placeholder={placeholder}
          className="flex-1"
        />
      </div>
    );
  }
);

PhoneInput.displayName = "PhoneInput";
