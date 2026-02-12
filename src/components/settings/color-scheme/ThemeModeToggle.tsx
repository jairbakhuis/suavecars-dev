import { useTranslation } from "react-i18next";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Sun, Moon } from "lucide-react";

interface ThemeModeToggleProps {
  isDarkMode: boolean;
  onDarkModeChange: (isDark: boolean) => void;
}

export function ThemeModeToggle({ isDarkMode, onDarkModeChange }: ThemeModeToggleProps) {
  const { t } = useTranslation();

  return (
    <div className="flex items-center justify-between p-4 rounded-lg border bg-muted/30">
      <div className="flex items-center gap-3">
        {isDarkMode ? (
          <Moon className="h-5 w-5 text-muted-foreground" />
        ) : (
          <Sun className="h-5 w-5 text-amber-500" />
        )}
        <div>
          <Label htmlFor="dark-mode" className="text-sm font-medium cursor-pointer">
            {t("settings.websiteTheme")}
          </Label>
          <p className="text-xs text-muted-foreground">
            {isDarkMode ? t("settings.darkModeDescription") : t("settings.lightModeDescription")}
          </p>
        </div>
      </div>
      <Switch id="dark-mode" checked={isDarkMode} onCheckedChange={onDarkModeChange} />
    </div>
  );
}
