export type ThemePalette =
  | "ocean"
  | "indigo"
  | "rose"
  | "emerald"
  | "amber"
  | "slate";

export type ThemeMode = "light" | "dark" | "system";
export type ThemeFont = "jakarta" | "poppins" | "inter" | "fira";
export type ThemeFontScale = "sm" | "md" | "lg";
export type ThemeRadius = "sharp" | "balanced" | "soft";

export interface ThemeConfig {
  palette: ThemePalette;
  mode: ThemeMode;
  fontFamily: ThemeFont;
  fontScale: ThemeFontScale;
  radius: ThemeRadius;
}

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  palette: "ocean",
  mode: "light",
  fontFamily: "fira",
  fontScale: "md",
  radius: "balanced",
};

export interface PaletteOption {
  id: ThemePalette;
  label: string;
  description: string;
  primarySwatch: string;
  accentSwatch: string;
}

export const PALETTE_OPTIONS: PaletteOption[] = [
  {
    id: "ocean",
    label: "Okyanus",
    description: "Takvim mavisi ve taze zümrüt vurgular",
    primarySwatch: "#0284c7",
    accentSwatch: "#059669",
  },
  {
    id: "indigo",
    label: "İndigo",
    description: "Modern kurumsal lacivert ve mor tonlar",
    primarySwatch: "#4f46e5",
    accentSwatch: "#0ea5e9",
  },
  {
    id: "rose",
    label: "Gül Kurusu",
    description: "Güzellik salonları ve estetik merkezler için zarif ton",
    primarySwatch: "#be185d",
    accentSwatch: "#e11d48",
  },
  {
    id: "emerald",
    label: "Zümrüt",
    description: "Klinik, wellness ve doğal yaşam için ferah palet",
    primarySwatch: "#047857",
    accentSwatch: "#0d9488",
  },
  {
    id: "amber",
    label: "Kehribar",
    description: "Sıcak, samimi ve butik işletme görünümü",
    primarySwatch: "#b45309",
    accentSwatch: "#d97706",
  },
  {
    id: "slate",
    label: "Kurumsal Gri",
    description: "Minimalist ve yüksek kontrastlı klasik palet",
    primarySwatch: "#334155",
    accentSwatch: "#0284c7",
  },
];

export const FONT_OPTIONS: { id: ThemeFont; label: string; sample: string }[] = [
  { id: "fira", label: "Fira Sans", sample: "Teknik, net ve yüksek okunabilirlik" },
  { id: "jakarta", label: "Plus Jakarta Sans", sample: "Modern SaaS ve zarif geometri" },
  { id: "inter", label: "Inter", sample: "Sade, dengeli ve veri odaklı" },
  { id: "poppins", label: "Poppins", sample: "Yuvarlak hatlı ve dinamik" },
];

export const FONT_SCALE_OPTIONS: { id: ThemeFontScale; label: string; value: string }[] = [
  { id: "sm", label: "Kompakt", value: "14px" },
  { id: "md", label: "Standart", value: "15px" },
  { id: "lg", label: "Büyük", value: "16px" },
];

export const RADIUS_OPTIONS: { id: ThemeRadius; label: string; value: string }[] = [
  { id: "sharp", label: "Keskin", value: "0.375rem" },
  { id: "balanced", label: "Dengeli", value: "0.625rem" },
  { id: "soft", label: "Yumuşak", value: "0.9rem" },
];

const VALID_PALETTES = new Set<ThemePalette>(["ocean", "indigo", "rose", "emerald", "amber", "slate"]);
const VALID_MODES = new Set<ThemeMode>(["light", "dark", "system"]);
const VALID_FONTS = new Set<ThemeFont>(["jakarta", "poppins", "inter", "fira"]);
const VALID_SCALES = new Set<ThemeFontScale>(["sm", "md", "lg"]);
const VALID_RADII = new Set<ThemeRadius>(["sharp", "balanced", "soft"]);

export function sanitizeThemeConfig(input: unknown): Partial<ThemeConfig> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const obj = input as Record<string, unknown>;
  const out: Partial<ThemeConfig> = {};
  if (typeof obj.palette === "string" && VALID_PALETTES.has(obj.palette as ThemePalette)) {
    out.palette = obj.palette as ThemePalette;
  }
  if (typeof obj.mode === "string" && VALID_MODES.has(obj.mode as ThemeMode)) {
    out.mode = obj.mode as ThemeMode;
  }
  if (typeof obj.fontFamily === "string" && VALID_FONTS.has(obj.fontFamily as ThemeFont)) {
    out.fontFamily = obj.fontFamily as ThemeFont;
  }
  if (typeof obj.fontScale === "string" && VALID_SCALES.has(obj.fontScale as ThemeFontScale)) {
    out.fontScale = obj.fontScale as ThemeFontScale;
  }
  if (typeof obj.radius === "string" && VALID_RADII.has(obj.radius as ThemeRadius)) {
    out.radius = obj.radius as ThemeRadius;
  }
  return out;
}

export function resolveThemeConfig(
  tenantTheme?: unknown,
  userOverride?: unknown
): ThemeConfig {
  return {
    ...DEFAULT_THEME_CONFIG,
    ...sanitizeThemeConfig(tenantTheme),
    ...sanitizeThemeConfig(userOverride),
  };
}
