import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Palette } from "lucide-react";
import { predefinedSchemes, darkPredefinedSchemes } from "./color-scheme/schemes";
import { SchemeCard } from "./color-scheme/SchemeCard";
import { ThemeModeToggle } from "./color-scheme/ThemeModeToggle";
import { ColorPreview } from "./color-scheme/ColorPreview";
import { LogoColorExtractor } from "./color-scheme/LogoColorExtractor";
import type { ColorScheme, ColorSchemeSelectorProps } from "./color-scheme/types";

// Re-export types for backward compatibility
export type { ColorScheme } from "./color-scheme/types";

export function ColorSchemeSelector({
  logoUrl,
  selectedScheme,
  customColors,
  isDarkMode,
  onSchemeSelect,
  onDarkModeChange,
}: ColorSchemeSelectorProps) {
  const { t } = useTranslation();

  const handleSelectPredefined = (schemeKey: string) => {
    const scheme = predefinedSchemes[schemeKey] || darkPredefinedSchemes[schemeKey];
    if (scheme) {
      onSchemeSelect(schemeKey, scheme.colors);
    }
  };

  const getActiveColors = (): ColorScheme => {
    if (selectedScheme === "custom" && customColors) return customColors;
    return (
      predefinedSchemes[selectedScheme]?.colors ||
      darkPredefinedSchemes[selectedScheme]?.colors ||
      predefinedSchemes.classic_red.colors
    );
  };

  const schemes = isDarkMode ? darkPredefinedSchemes : predefinedSchemes;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Palette className="h-5 w-5" />
          {t("settings.colorScheme")}
        </CardTitle>
        <CardDescription>{t("settings.colorSchemeDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <ThemeModeToggle isDarkMode={isDarkMode} onDarkModeChange={onDarkModeChange} />

        {logoUrl && (
          <LogoColorExtractor
            logoUrl={logoUrl}
            selectedScheme={selectedScheme}
            onSchemeSelect={onSchemeSelect}
          />
        )}

        <div className="space-y-3">
          <p className="text-sm font-medium">
            {isDarkMode ? "Dark Theme Palettes" : t("settings.chooseColorScheme")}
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {Object.entries(schemes).map(([key, scheme]) => (
              <SchemeCard
                key={key}
                name={scheme.name}
                colors={scheme.colors}
                isSelected={selectedScheme === key}
                onClick={() => handleSelectPredefined(key)}
              />
            ))}
          </div>
        </div>

        <ColorPreview activeColors={getActiveColors()} isDarkMode={isDarkMode} />
      </CardContent>
    </Card>
  );
}
