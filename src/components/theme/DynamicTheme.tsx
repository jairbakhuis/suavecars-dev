import { ReactNode, useEffect, useState } from "react";
import { useBusinessSettings } from "@/hooks/use-settings";

interface ColorValue {
  h: number;
  s: number;
  l: number;
}

interface ColorScheme {
  primary: ColorValue;
  accent: ColorValue;
  secondary: ColorValue;
}

const defaultColors: ColorScheme = {
  primary: { h: 0, s: 0, l: 25 },
  accent: { h: 25, s: 95, l: 53 },
  secondary: { h: 30, s: 30, l: 96 },
};

interface DynamicThemeProps {
  children: ReactNode;
}

export function DynamicTheme({ children }: DynamicThemeProps) {
  const { data: settings = [], isLoading } = useBusinessSettings();
  const [themeReady, setThemeReady] = useState(false);

  useEffect(() => {
    // Don't apply theme until settings have loaded
    if (isLoading) return;

    const customColorsSetting = settings.find((s) => s.key === "custom_colors")?.value;
    const isDarkMode = settings.find((s) => s.key === "website_dark_mode")?.value === "true";
    
    let colors: ColorScheme = defaultColors;
    
    if (customColorsSetting) {
      try {
        const parsed = JSON.parse(customColorsSetting);
        if (parsed.primary && parsed.accent && parsed.secondary) {
          colors = parsed;
        }
      } catch (e) {
        console.error("Failed to parse custom colors:", e);
      }
    }

    const root = document.documentElement;
    
    const toHSL = (color: ColorValue) => `${color.h} ${color.s}% ${color.l}%`;
    const getForeground = (color: ColorValue) => {
      // Ensure enough contrast: use white for dark colors, dark for light colors
      // Use a more conservative threshold for better readability
      return color.l > 55 ? "0 0% 10%" : "0 0% 100%";
    };
    
    root.style.setProperty("--dynamic-primary", toHSL(colors.primary));
    root.style.setProperty("--dynamic-primary-foreground", getForeground(colors.primary));
    root.style.setProperty("--primary", toHSL(colors.primary));
    root.style.setProperty("--primary-foreground", getForeground(colors.primary));
    
    root.style.setProperty("--dynamic-accent", toHSL(colors.accent));
    root.style.setProperty("--dynamic-accent-foreground", getForeground(colors.accent));
    root.style.setProperty("--accent", toHSL(colors.accent));
    root.style.setProperty("--accent-foreground", getForeground(colors.accent));
    
    root.style.setProperty("--dynamic-secondary", toHSL(colors.secondary));
    root.style.setProperty("--dynamic-secondary-foreground", colors.secondary.l > 50 ? toHSL(colors.primary) : "0 0% 100%");
    root.style.setProperty("--secondary", toHSL(colors.secondary));
    root.style.setProperty("--secondary-foreground", colors.secondary.l > 50 ? toHSL(colors.primary) : "0 0% 100%");
    
    root.style.setProperty("--ring", toHSL(colors.accent));

    root.style.setProperty("--dynamic-dark-mode", isDarkMode ? "1" : "0");
    
    if (isDarkMode) {
      root.style.setProperty("--dynamic-background", "222 47% 11%");
      root.style.setProperty("--dynamic-foreground", "210 40% 98%");
      root.style.setProperty("--dynamic-card", "222 47% 14%");
      root.style.setProperty("--dynamic-card-foreground", "210 40% 98%");
      root.style.setProperty("--dynamic-muted", "217 33% 17%");
      root.style.setProperty("--dynamic-muted-foreground", "215 20% 65%");
      root.style.setProperty("--dynamic-border", "217 33% 20%");
      
      root.style.setProperty("--background", "222 47% 11%");
      root.style.setProperty("--foreground", "210 40% 98%");
      root.style.setProperty("--card", "222 47% 14%");
      root.style.setProperty("--card-foreground", "210 40% 98%");
      root.style.setProperty("--popover", "222 47% 14%");
      root.style.setProperty("--popover-foreground", "210 40% 98%");
      root.style.setProperty("--muted", "217 33% 17%");
      root.style.setProperty("--muted-foreground", "215 20% 65%");
      root.style.setProperty("--border", "217 33% 20%");
      root.style.setProperty("--input", "217 33% 20%");
    } else {
      root.style.setProperty("--dynamic-background", "0 0% 100%");
      root.style.setProperty("--dynamic-foreground", "222 47% 11%");
      root.style.setProperty("--dynamic-card", "0 0% 100%");
      root.style.setProperty("--dynamic-card-foreground", "222 47% 11%");
      root.style.setProperty("--dynamic-muted", `${colors.secondary.h} ${Math.max(colors.secondary.s - 20, 10)}% ${Math.min(colors.secondary.l + 2, 98)}%`);
      root.style.setProperty("--dynamic-muted-foreground", "215 16% 47%");
      root.style.setProperty("--dynamic-border", `${colors.secondary.h} ${Math.max(colors.secondary.s - 10, 10)}% ${colors.secondary.l - 6}%`);
      
      root.style.setProperty("--background", "0 0% 100%");
      root.style.setProperty("--foreground", "222 47% 11%");
      root.style.setProperty("--card", "0 0% 100%");
      root.style.setProperty("--card-foreground", "222 47% 11%");
      root.style.setProperty("--popover", "0 0% 100%");
      root.style.setProperty("--popover-foreground", "222 47% 11%");
      root.style.setProperty("--muted", `${colors.secondary.h} ${Math.max(colors.secondary.s - 20, 10)}% ${Math.min(colors.secondary.l + 2, 98)}%`);
      root.style.setProperty("--muted-foreground", "215 16% 47%");
      root.style.setProperty("--border", `${colors.secondary.h} ${Math.max(colors.secondary.s - 10, 10)}% ${colors.secondary.l - 6}%`);
      root.style.setProperty("--input", `${colors.secondary.h} ${Math.max(colors.secondary.s - 10, 10)}% ${colors.secondary.l - 6}%`);
    }

    // Mark theme as ready after applying
    setThemeReady(true);

    return () => {
      const propsToRemove = [
        "--dynamic-primary", "--dynamic-primary-foreground",
        "--dynamic-accent", "--dynamic-accent-foreground",
        "--dynamic-secondary", "--dynamic-secondary-foreground",
        "--dynamic-dark-mode", "--dynamic-background", "--dynamic-foreground",
        "--dynamic-card", "--dynamic-card-foreground",
        "--dynamic-muted", "--dynamic-muted-foreground", "--dynamic-border",
        "--primary", "--primary-foreground",
        "--accent", "--accent-foreground",
        "--secondary", "--secondary-foreground",
        "--ring",
        "--background", "--foreground",
        "--card", "--card-foreground",
        "--popover", "--popover-foreground",
        "--muted", "--muted-foreground",
        "--border", "--input",
      ];
      propsToRemove.forEach((prop) => root.style.removeProperty(prop));
    };
  }, [settings, isLoading]);

  return (
    <div
      style={{
        opacity: themeReady ? 1 : 0,
        transition: "opacity 0.15s ease-in",
      }}
    >
      {children}
    </div>
  );
}
