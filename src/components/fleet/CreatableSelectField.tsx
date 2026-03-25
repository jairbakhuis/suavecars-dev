import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Check, X } from "lucide-react";
import { Separator } from "@/components/ui/separator";

interface CreatableSelectFieldProps {
  label: string;
  required?: boolean;
  value: string;
  onValueChange: (value: string) => void;
  options: { value: string; label: string }[];
  emptyMessage: string;
  onCreateNew: (label: string) => Promise<string>; // returns the new value
  createPlaceholder?: string;
}

export function CreatableSelectField({
  label,
  required,
  value,
  onValueChange,
  options,
  emptyMessage,
  onCreateNew,
  createPlaceholder = "Enter name...",
}: CreatableSelectFieldProps) {
  const { t } = useTranslation();
  const [isCreating, setIsCreating] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [saving, setSaving] = useState(false);

  const handleCreate = async () => {
    if (!newLabel.trim()) return;
    setSaving(true);
    try {
      const newValue = await onCreateNew(newLabel.trim());
      onValueChange(newValue);
      setNewLabel("");
      setIsCreating(false);
    } catch {
      // error handled by caller
    } finally {
      setSaving(false);
    }
  };

  if (isCreating) {
    return (
      <div className="space-y-2">
        <Label>{label} {required && "*"}</Label>
        <div className="flex gap-2">
          <Input
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder={createPlaceholder}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleCreate();
              }
              if (e.key === "Escape") {
                setIsCreating(false);
                setNewLabel("");
              }
            }}
          />
          <Button
            type="button"
            size="icon"
            variant="default"
            onClick={handleCreate}
            disabled={!newLabel.trim() || saving}
          >
            <Check className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={() => {
              setIsCreating(false);
              setNewLabel("");
            }}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Label>{label} {required && "*"}</Label>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger>
          <SelectValue placeholder={t("common.select")} />
        </SelectTrigger>
        <SelectContent>
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
          {options.length === 0 && (
            <div className="px-2 py-2 text-sm text-muted-foreground text-center">
              {emptyMessage}
            </div>
          )}
          <Separator className="my-1" />
          <button
            type="button"
            className="flex w-full items-center gap-2 px-2 py-1.5 text-sm cursor-pointer rounded-sm hover:bg-accent hover:text-accent-foreground"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsCreating(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            {t("common.addNew", "Add new")}
          </button>
        </SelectContent>
      </Select>
    </div>
  );
}
