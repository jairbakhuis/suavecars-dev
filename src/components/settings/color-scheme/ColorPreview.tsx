import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import type { ColorScheme } from "./types";
import { hslToString } from "./types";

interface ColorPreviewProps {
  activeColors: ColorScheme;
  isDarkMode: boolean;
}

export function ColorPreview({ activeColors, isDarkMode }: ColorPreviewProps) {
  const { t } = useTranslation();

  return (
    <div className="space-y-3 pt-4 border-t">
      <p className="text-sm font-medium">{t("settings.livePreview")}</p>
      <div
        className={cn("p-4 rounded-lg border transition-colors", isDarkMode ? "bg-gray-900" : "")}
        style={{ backgroundColor: isDarkMode ? undefined : hslToString(activeColors.secondary) }}
      >
        <div className="flex items-center gap-3 mb-3">
          <div
            className="h-8 w-8 rounded-lg flex items-center justify-center text-white font-bold text-sm"
            style={{ backgroundColor: hslToString(activeColors.primary) }}
          >
            R
          </div>
          <span
            className="font-semibold"
            style={{ color: isDarkMode ? "white" : hslToString(activeColors.primary) }}
          >
            Suave Carrental
          </span>
        </div>
        <div className="flex gap-2">
          <button
            className="px-3 py-1.5 rounded text-sm text-white"
            style={{ backgroundColor: hslToString(activeColors.primary) }}
          >
            {t("settings.previewButton")}
          </button>
          <button
            className="px-3 py-1.5 rounded text-sm text-white"
            style={{ backgroundColor: hslToString(activeColors.accent) }}
          >
            {t("settings.previewAccent")}
          </button>
        </div>
      </div>
    </div>
  );
}
