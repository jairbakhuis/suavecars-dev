import { useState } from "react";
import * as icons from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { Search, X } from "lucide-react";

// Curated set of icons suitable for rental/car business
const ICON_SET: string[] = [
  // Vehicles & Transport
  "Car", "Truck", "Bus", "Bike", "Plane", "Ship", "Train",
  // Safety & Insurance
  "Shield", "ShieldCheck", "ShieldAlert", "Lock", "Key", "Umbrella",
  // Navigation & Location
  "MapPin", "Map", "Navigation", "Compass", "Globe",
  // People & Service
  "User", "Users", "UserCheck", "Headphones", "Phone", "MessageCircle",
  // Items & Equipment
  "Package", "Briefcase", "Luggage", "Camera", "Laptop", "Smartphone",
  // Baby & Kids
  "Baby", "BabyIcon",
  // Fuel & Energy
  "Fuel", "Battery", "BatteryFull", "Zap", "Flame",
  // Tools & Maintenance
  "Wrench", "Tool", "Settings", "Settings2", "Cog", "Hammer",
  // Finance & Payment
  "DollarSign", "CreditCard", "Wallet", "Receipt", "Tag", "Percent",
  // Nature & Weather
  "Sun", "Moon", "Cloud", "Wind", "Snowflake", "Thermometer",
  // Time
  "Clock", "Calendar", "AlarmClock", "Timer",
  // Documents
  "FileText", "File", "Clipboard", "BookOpen", "PenLine",
  // Stars & Rating
  "Star", "Heart", "ThumbsUp", "Award", "Trophy", "Gem",
  // Arrows & Direction
  "ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "ChevronRight",
  // Wifi & Tech
  "Wifi", "Bluetooth", "Radio", "Tv", "Monitor",
  // Food & Drink
  "Coffee", "Utensils", "Wine",
  // Fitness
  "Activity", "Dumbbell",
  // Misc
  "Info", "CheckCircle", "AlertCircle", "XCircle", "PlusCircle", "Gift",
  "Sparkles", "Smile", "Bell", "Eye", "Layers", "Grid3x3",
];

// Filter only valid Lucide icon names
const VALID_ICONS = ICON_SET.filter((name) => name in icons);

interface IconPickerProps {
  value?: string | null;
  onChange: (iconName: string | null) => void;
  placeholder?: string;
}

export function renderIcon(iconName: string | null | undefined, className?: string) {
  if (!iconName || !(iconName in icons)) return null;
  const IconComponent = (icons as any)[iconName] as React.FC<{ className?: string }>;
  return <IconComponent className={className ?? "h-4 w-4"} />;
}

export function IconPicker({ value, onChange, placeholder = "Choose icon" }: IconPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const filtered = VALID_ICONS.filter((name) =>
    name.toLowerCase().includes(search.toLowerCase())
  );

  const SelectedIcon = value && value in icons ? (icons as any)[value] as React.FC<{ className?: string }> : null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          className="w-full justify-start gap-2 font-normal"
        >
          {SelectedIcon ? (
            <>
              <SelectedIcon className="h-4 w-4 text-muted-foreground" />
              <span>{value}</span>
            </>
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-3" align="start">
        <div className="flex items-center gap-2 mb-3">
          <div className="relative flex-1">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              className="pl-7 h-8 text-sm"
              placeholder="Search icons..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {value && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={() => { onChange(null); setOpen(false); }}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
        <ScrollArea className="h-52">
          <div className="grid grid-cols-6 gap-1">
            {filtered.map((iconName) => {
              const IconComp = (icons as any)[iconName] as React.FC<{ className?: string }>;
              const isSelected = value === iconName;
              return (
                <button
                  key={iconName}
                  title={iconName}
                  onClick={() => { onChange(iconName); setOpen(false); }}
                  className={cn(
                    "flex items-center justify-center rounded-md p-2 hover:bg-accent transition-colors",
                    isSelected && "bg-primary/10 text-primary ring-1 ring-primary/30"
                  )}
                >
                  <IconComp className="h-4 w-4" />
                </button>
              );
            })}
            {filtered.length === 0 && (
              <p className="col-span-6 text-center text-sm text-muted-foreground py-4">
                No icons found
              </p>
            )}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
