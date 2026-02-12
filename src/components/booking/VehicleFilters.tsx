import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { useCurrency } from "@/hooks/use-currency";

interface VehicleFiltersProps {
  categories: string[];
  selectedCategories: string[];
  onCategoryChange: (categories: string[]) => void;
  transmissions: string[];
  selectedTransmissions: string[];
  onTransmissionChange: (transmissions: string[]) => void;
  fuelTypes: string[];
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
          <span className="text-sm font-medium">Active Filters</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClearFilters}
            className="h-auto p-0 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4 mr-1" />
            Clear all
          </Button>
        </div>
      )}

      {/* Category */}
      {categories.length > 0 && (
        <div className="space-y-3">
          <Label className="text-base">Category</Label>
          <div className="space-y-2">
            {categories.map((category) => (
              <div key={category} className="flex items-center space-x-2">
                <Checkbox
                  id={`category-${category}`}
                  checked={selectedCategories.includes(category)}
                  onCheckedChange={() => toggleCategory(category)}
                />
                <label
                  htmlFor={`category-${category}`}
                  className="text-sm cursor-pointer"
                >
                  {category}
                </label>
              </div>
            ))}
          </div>
        </div>
      )}

      <Separator />

      {/* Transmission */}
      {transmissions.length > 0 && (
        <div className="space-y-3">
          <Label className="text-base">Transmission</Label>
          <div className="space-y-2">
            {transmissions.map((transmission) => (
              <div key={transmission} className="flex items-center space-x-2">
                <Checkbox
                  id={`transmission-${transmission}`}
                  checked={selectedTransmissions.includes(transmission)}
                  onCheckedChange={() => toggleTransmission(transmission)}
                />
                <label
                  htmlFor={`transmission-${transmission}`}
                  className="text-sm capitalize cursor-pointer"
                >
                  {transmission}
                </label>
              </div>
            ))}
          </div>
        </div>
      )}

      <Separator />

      {/* Fuel Type */}
      {fuelTypes.length > 0 && (
        <div className="space-y-3">
          <Label className="text-base">Fuel Type</Label>
          <div className="space-y-2">
            {fuelTypes.map((fuelType) => (
              <div key={fuelType} className="flex items-center space-x-2">
                <Checkbox
                  id={`fuel-${fuelType}`}
                  checked={selectedFuelTypes.includes(fuelType)}
                  onCheckedChange={() => toggleFuelType(fuelType)}
                />
                <label
                  htmlFor={`fuel-${fuelType}`}
                  className="text-sm capitalize cursor-pointer"
                >
                  {fuelType}
                </label>
              </div>
            ))}
          </div>
        </div>
      )}

      <Separator />

      {/* Price Range */}
      <div className="space-y-3">
        <Label className="text-base">Price per Day</Label>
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
