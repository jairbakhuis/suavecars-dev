export interface ColorScheme {
  primary: { h: number; s: number; l: number };
  accent: { h: number; s: number; l: number };
  secondary: { h: number; s: number; l: number };
}

export interface ColorVariant {
  name: string;
  colors: ColorScheme;
}

export interface ColorSchemeSelectorProps {
  logoUrl: string | null;
  selectedScheme: string;
  customColors: ColorScheme | null;
  isDarkMode: boolean;
  onSchemeSelect: (scheme: string, colors: ColorScheme) => void;
  onDarkModeChange: (isDark: boolean) => void;
}

export const hslToString = (color: { h: number; s: number; l: number }) =>
  `hsl(${color.h}, ${color.s}%, ${color.l}%)`;
