import type { ColorScheme } from "./types";

export const predefinedSchemes: Record<string, { name: string; colors: ColorScheme }> = {
  classic_red: {
    name: "Classic Red",
    colors: {
      primary: { h: 0, s: 78, l: 52 },
      accent: { h: 0, s: 95, l: 10 },
      secondary: { h: 40, s: 100, l: 96 },
    },
  },
  gold_burgundy: {
    name: "Gold & Burgundy",
    colors: {
      primary: { h: 345, s: 83, l: 24 },
      accent: { h: 43, s: 97, l: 56 },
      secondary: { h: 0, s: 0, l: 97 },
    },
  },
  royal_blue: {
    name: "Royal Blue",
    colors: {
      primary: { h: 220, s: 82, l: 30 },
      accent: { h: 233, s: 97, l: 15 },
      secondary: { h: 48, s: 93, l: 95 },
    },
  },
};

export const darkPredefinedSchemes: Record<string, { name: string; colors: ColorScheme }> = {
  midnight_gold: {
    name: "Midnight Gold",
    colors: {
      primary: { h: 213, s: 100, l: 20 },
      accent: { h: 43, s: 100, l: 50 },
      secondary: { h: 210, s: 100, l: 4 },
    },
  },
  retro_warm: {
    name: "Retro Warm",
    colors: {
      primary: { h: 222, s: 26, l: 40 },
      accent: { h: 24, s: 89, l: 54 },
      secondary: { h: 30, s: 30, l: 83 },
    },
  },
  neon_purple: {
    name: "Neon Purple",
    colors: {
      primary: { h: 220, s: 22, l: 18 },
      accent: { h: 83, s: 100, l: 50 },
      secondary: { h: 264, s: 100, l: 66 },
    },
  },
};
