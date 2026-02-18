import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { useCurrency } from "@/hooks/use-currency";
import { useTranslation } from "react-i18next";
import { renderIcon } from "@/components/ui/icon-picker";

interface CategoryOption {
  name: string;
  icon?: string | null;
}

interface ConfigOption {
  value: string;
  label: string;
  icon?: string | null;
}

interface VehicleFiltersProps {
  categories: CategoryOption[];
  selectedCategories: string[];
  onCategoryChange: (categories: string[]) => void;
  transmissions: ConfigOption[];
  selectedTransmissions: string[];
  onTransmissionChange: (transmissions: string[]) => void;
  fuelTypes: ConfigOption[];
  selectedFuelTypes: string[];
  onFuelTypeChange: (fuelTypes: string[]) => void;
  priceRange: [number, number];
  maxPrice: number;
  onPriceChange: (range: [number, number]) => void;
  onClearFilters: () => void;
}

export function VehicleFilters({
  categories,
  selectedCategories,
  onCategoryChange,
  transmissions,
  selectedTransmissions,
  onTransmissionChange,
  fuelTypes,
  selectedFuelTypes,
  onFuelTypeChange,
  priceRange,
  maxPrice,
  onPriceChange,
  onClearFilters,
}: VehicleFiltersProps) {
  const { format } = useCurrency();
  const { t } = useTranslation();
  
  const hasActiveFilters = 
    selectedCategories.length > 0 || 
    selectedTransmissions.length > 0 || 
    selectedFuelTypes.length > 0 ||
    priceRange[0] > 0 ||
    priceRange[1] < maxPrice;

  const toggleCategory = (category: string) => {
    if (selectedCategories.includes(category)) {
      onCategoryChange(selectedCategories.filter((c) => c !== category));
    } else {
      onCategoryChange([...selectedCategories, category]);
    }
  };

  const toggleTransmission = (transmission: string) => {
    if (selectedTransmissions.includes(transmission)) {
      onTransmissionChange(selectedTransmissions.filter((t) => t !== transmission));
    } else {
      onTransmissionChange([...selectedTransmissions, transmission]);
    }
  };

  const toggleFuelType = (fuelType: string) => {
    if (selectedFuelTypes.includes(fuelType)) {
      onFuelTypeChange(selectedFuelTypes.filter((f) => f !== fuelType));
    } else {
      onFuelTypeChange([...selectedFuelTypes, fuelType]);
    }
  };

  return (
    <div className="space-y-6">
      {hasActiveFilters && (
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">{t("public.vehicles.activeFilters")}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClearFilters}
            className="h-auto p-0 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4 mr-1" />
            {t("public.vehicles.clearAll")}
          </Button>
        </div>
      )}

      {categories.length > 0 && (
        <div className="space-y-3">
          <Label className="text-base">{t("public.vehicles.category")}</Label>
          <div className="space-y-2">
            {categories.map((cat) => (
              <div key={cat.name} className="flex items-center space-x-2">
                <Checkbox
                  id={`category-${cat.name}`}
                  checked={selectedCategories.includes(cat.name)}
                  onCheckedChange={() => toggleCategory(cat.name)}
                />
                <label
                  htmlFor={`category-${cat.name}`}
                  className="text-sm cursor-pointer flex items-center gap-1.5"
                >
                  {cat.icon && (
                    <span className="text-muted-foreground">
                      {renderIcon(cat.icon, "h-3.5 w-3.5")}
                    </span>
                  )}
                  {cat.name}
                </label>
              </div>
            ))}
          </div>
        </div>
      )}

      <Separator />

      {transmissions.length > 0 && (
        <div className="space-y-3">
          <Label className="text-base">{t("public.vehicles.transmission")}</Label>
          <div className="space-y-2">
            {transmissions.map((tr) => (
              <div key={tr.value} className="flex items-center space-x-2">
                <Checkbox
                  id={`transmission-${tr.value}`}
                  checked={selectedTransmissions.includes(tr.value)}
                  onCheckedChange={() => toggleTransmission(tr.value)}
                />
                <label
                  htmlFor={`transmission-${tr.value}`}
                  className="text-sm capitalize cursor-pointer flex items-center gap-1.5"
                >
                  {tr.icon && (
                    <span className="text-muted-foreground">
                      {renderIcon(tr.icon, "h-3.5 w-3.5")}
                    </span>
                  )}
                  {tr.label || tr.value}
                </label>
              </div>
            ))}
          </div>
        </div>
      )}

      <Separator />

      {fuelTypes.length > 0 && (
        <div className="space-y-3">
          <Label className="text-base">{t("public.vehicles.fuelType")}</Label>
          <div className="space-y-2">
            {fuelTypes.map((ft) => (
              <div key={ft.value} className="flex items-center space-x-2">
                <Checkbox
                  id={`fuel-${ft.value}`}
                  checked={selectedFuelTypes.includes(ft.value)}
                  onCheckedChange={() => toggleFuelType(ft.value)}
                />
                <label
                  htmlFor={`fuel-${ft.value}`}
                  className="text-sm capitalize cursor-pointer flex items-center gap-1.5"
                >
                  {ft.icon && (
                    <span className="text-muted-foreground">
                      {renderIcon(ft.icon, "h-3.5 w-3.5")}
                    </span>
                  )}
                  {ft.label || ft.value}
                </label>
              </div>
            ))}
          </div>
        </div>
      )}

      <Separator />

      <div className="space-y-3">
        <Label className="text-base">{t("public.vehicles.pricePerDay")}</Label>
        <div className="px-2">
          <Slider
            value={priceRange}
            onValueChange={(value) => onPriceChange(value as [number, number])}
            max={maxPrice}
            min={0}
            step={10}
            className="mt-2"
          />
          <div className="flex justify-between mt-2 text-sm text-muted-foreground">
            <span>{format(priceRange[0])}</span>
            <span>{format(priceRange[1])}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
