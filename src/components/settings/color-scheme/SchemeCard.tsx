import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ColorScheme } from "./types";
import { hslToString } from "./types";

interface SchemeCardProps {
  name: string;
  colors: ColorScheme;
  isSelected: boolean;
  onClick: () => void;
}

export function SchemeCard({ name, colors, isSelected, onClick }: SchemeCardProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "relative p-4 rounded-lg border-2 transition-all text-left",
        isSelected
          ? "border-primary ring-2 ring-primary/20"
          : "border-border hover:border-primary/50"
      )}
    >
      {isSelected && (
        <div className="absolute top-2 right-2">
          <Check className="h-4 w-4 text-primary" />
        </div>
      )}
      <div className="flex gap-2 mb-2">
        <div className="h-6 w-6 rounded-full border" style={{ backgroundColor: hslToString(colors.primary) }} />
        <div className="h-6 w-6 rounded-full border" style={{ backgroundColor: hslToString(colors.accent) }} />
        <div className="h-6 w-6 rounded-full border" style={{ backgroundColor: hslToString(colors.secondary) }} />
      </div>
      <p className="font-medium text-sm">{name}</p>
    </button>
  );
}
