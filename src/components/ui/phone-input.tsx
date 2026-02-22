import * as React from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { ChevronsUpDown } from "lucide-react";
import { countryPhoneCodes, getPhoneCodeByCountry, type CountryPhoneCode } from "@/lib/country-phone-codes";

function parsePhoneValue(value: string): { countryCode: string; number: string } {
  if (!value) return { countryCode: "+599", number: "" };

  const sorted = [...countryPhoneCodes].sort((a, b) => b.code.length - a.code.length);
  const cleaned = value.replace(/\s/g, "");

  for (const cc of sorted) {
    if (cleaned.startsWith(cc.code)) {
      return { countryCode: cc.code, number: cleaned.slice(cc.code.length) };
    }
  }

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
  selectedCountry?: string;
}

export const PhoneInput = React.forwardRef<HTMLInputElement, PhoneInputProps>(
  ({ value, onChange, className, placeholder = "9 123 4567", selectedCountry }, ref) => {
    const parsed = parsePhoneValue(value);
    const [countryCode, setCountryCode] = React.useState(parsed.countryCode);
    const [number, setNumber] = React.useState(parsed.number);
    const [open, setOpen] = React.useState(false);

    // Sync from external value changes
    React.useEffect(() => {
      const p = parsePhoneValue(value);
      setCountryCode(p.countryCode);
      setNumber(p.number);
    }, [value]);

    // When selectedCountry changes and number is empty, prefill the country code
    React.useEffect(() => {
      if (selectedCountry) {
        const match = getPhoneCodeByCountry(selectedCountry);
        if (match && !number) {
          setCountryCode(match.code);
          onChange(`${match.code}${number}`);
        }
      }
    }, [selectedCountry]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleCodeSelect = (entry: CountryPhoneCode) => {
      setCountryCode(entry.code);
      onChange(`${entry.code}${number}`);
      setOpen(false);
    };

    const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value.replace(/[^\d\s]/g, "");
      setNumber(val);
      onChange(`${countryCode}${val.replace(/\s/g, "")}`);
    };

    const selectedEntry = countryPhoneCodes.find((c) => c.code === countryCode);

    return (
      <div className={cn("flex gap-2", className)}>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={open}
              className="w-[130px] shrink-0 justify-between px-3 font-normal"
            >
              <span className="truncate">
                {selectedEntry ? `${selectedEntry.flag} ${selectedEntry.code}` : countryCode}
              </span>
              <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[280px] p-0 z-50 bg-popover" align="start">
            <Command>
              <CommandInput placeholder="Search country or code..." />
              <CommandList>
                <CommandEmpty>No country found.</CommandEmpty>
                <CommandGroup>
                  {countryPhoneCodes.map((cc) => (
                    <CommandItem
                      key={`${cc.country}-${cc.code}`}
                      value={`${cc.country} ${cc.code}`}
                      onSelect={() => handleCodeSelect(cc)}
                    >
                      <span className="mr-2">{cc.flag}</span>
                      <span className="flex-1 truncate">{cc.country}</span>
                      <span className="ml-2 text-muted-foreground text-xs">{cc.code}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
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
