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

export const THEME_STORAGE_KEY = "rt-theme-config";

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  palette: "ocean",
  mode: "light",
  fontFamily: "jakarta",
  fontScale: "md",
  radius: "balanced",
};

export interface PalettePreviewTokens {
  bg: string;
  sidebar: string;
  card: string;
  border: string;
  primary: string;
  accent: string;
  text: string;
}

export interface PaletteOption {
  id: ThemePalette;
  label: string;
  tagline: string;
  description: string;
  primarySwatch: string;
  accentSwatch: string;
  lightPreview: PalettePreviewTokens;
  darkPreview: PalettePreviewTokens;
}

export const PALETTE_OPTIONS: PaletteOption[] = [
  {
    id: "slate",
    label: "Kurumsal Nötr",
    tagline: "Graphite Swiss",
    description: "Minimalist, yüksek kontrastlı nötr yüzey ve sade vurgular",
    primarySwatch: "#111827",
    accentSwatch: "#0f766e",
    lightPreview: {
      bg: "#f7f8fa",
      sidebar: "#f2f4f7",
      card: "#ffffff",
      border: "#e3e7ee",
      primary: "#111827",
      accent: "#0f766e",
      text: "#090d16",
    },
    darkPreview: {
      bg: "#090b0f",
      sidebar: "#0d1016",
      card: "#11141b",
      border: "#222836",
      primary: "#f3f5f8",
      accent: "#2dd4bf",
      text: "#f3f5f8",
    },
  },
  {
    id: "ocean",
    label: "Kurumsal Mavi",
    tagline: "Executive Steel",
    description: "Dengeli çelik mavisi ve profesyonel turkuaz aksanlar",
    primarySwatch: "#0369a1",
    accentSwatch: "#0d9488",
    lightPreview: {
      bg: "#f6f8fb",
      sidebar: "#f0f4f9",
      card: "#ffffff",
      border: "#dde5ef",
      primary: "#0369a1",
      accent: "#0d9488",
      text: "#0b1220",
    },
    darkPreview: {
      bg: "#070d16",
      sidebar: "#0a111d",
      card: "#0e1624",
      border: "#1d2c44",
      primary: "#38bdf8",
      accent: "#2dd4bf",
      text: "#edf3fa",
    },
  },
  {
    id: "indigo",
    label: "Gece Lacivert",
    tagline: "Midnight Indigo",
    description: "Modern SaaS estetiğinde derin lacivert ve net kontrast",
    primarySwatch: "#3730a3",
    accentSwatch: "#0284c7",
    lightPreview: {
      bg: "#f7f8fc",
      sidebar: "#f1f3fa",
      card: "#ffffff",
      border: "#dfe3f0",
      primary: "#3730a3",
      accent: "#0284c7",
      text: "#0f1224",
    },
    darkPreview: {
      bg: "#090a14",
      sidebar: "#0c0e1b",
      card: "#111324",
      border: "#232845",
      primary: "#818cf8",
      accent: "#38bdf8",
      text: "#eef0fa",
    },
  },
  {
    id: "emerald",
    label: "Klinik Yeşil",
    tagline: "Botanical Forest",
    description: "Klinik, sağlık ve wellness işletmeleri için dingin yeşil",
    primarySwatch: "#047857",
    accentSwatch: "#0f766e",
    lightPreview: {
      bg: "#f5f9f7",
      sidebar: "#edf5f1",
      card: "#ffffff",
      border: "#d8e7df",
      primary: "#047857",
      accent: "#0f766e",
      text: "#0a1712",
    },
    darkPreview: {
      bg: "#07100c",
      sidebar: "#0a1410",
      card: "#0e1a15",
      border: "#1e352b",
      primary: "#34d399",
      accent: "#2dd4bf",
      text: "#ecf5f0",
    },
  },
  {
    id: "rose",
    label: "Estetik Gül",
    tagline: "Editorial Bordeaux",
    description: "Güzellik salonu ve estetik merkezler için zarif bordo-gül",
    primarySwatch: "#9f1239",
    accentSwatch: "#be123c",
    lightPreview: {
      bg: "#faf7f8",
      sidebar: "#f5eff2",
      card: "#ffffff",
      border: "#e8dce1",
      primary: "#9f1239",
      accent: "#be123c",
      text: "#190e13",
    },
    darkPreview: {
      bg: "#10090c",
      sidebar: "#140c10",
      card: "#1a1015",
      border: "#35212a",
      primary: "#fb7185",
      accent: "#f43f5e",
      text: "#f8eff2",
    },
  },
  {
    id: "amber",
    label: "Sıcak Bronz",
    tagline: "Warm Espresso",
    description: "Butik markalar için sıcak espresso ve kehribar dengesi",
    primarySwatch: "#92400e",
    accentSwatch: "#b45309",
    lightPreview: {
      bg: "#faf8f5",
      sidebar: "#f4f0e9",
      card: "#ffffff",
      border: "#e6dfd2",
      primary: "#92400e",
      accent: "#b45309",
      text: "#18130c",
    },
    darkPreview: {
      bg: "#100d09",
      sidebar: "#14110c",
      card: "#1a1610",
      border: "#352c20",
      primary: "#f59e0b",
      accent: "#fbbf24",
      text: "#f7f3ec",
    },
  },
];

export const FONT_OPTIONS: {
  id: ThemeFont;
  label: string;
  sample: string;
  cssVar: string;
}[] = [
  {
    id: "jakarta",
    label: "Plus Jakarta Sans",
    sample: "Modern kurumsal SaaS ve net geometri",
    cssVar: "var(--font-jakarta)",
  },
  {
    id: "inter",
    label: "Inter",
    sample: "Sade, dengeli ve veri yoğun ekranlar için",
    cssVar: "var(--font-inter)",
  },
  {
    id: "fira",
    label: "Fira Sans",
    sample: "Teknik, keskin ve yüksek okunabilirlik",
    cssVar: "var(--font-fira-sans)",
  },
  {
    id: "poppins",
    label: "Poppins",
    sample: "Yumuşak geometrik ve sıcak karakter",
    cssVar: "var(--font-poppins)",
  },
];

export const FONT_SCALE_OPTIONS: {
  id: ThemeFontScale;
  label: string;
  value: string;
}[] = [
  { id: "sm", label: "Kompakt", value: "14px" },
  { id: "md", label: "Standart", value: "15px" },
  { id: "lg", label: "Büyük", value: "16px" },
];

export const RADIUS_OPTIONS: {
  id: ThemeRadius;
  label: string;
  value: string;
}[] = [
  { id: "sharp", label: "Keskin", value: "0.375rem" },
  { id: "balanced", label: "Dengeli", value: "0.625rem" },
  { id: "soft", label: "Yumuşak", value: "0.875rem" },
];

const VALID_PALETTES = new Set<ThemePalette>([
  "ocean",
  "indigo",
  "rose",
  "emerald",
  "amber",
  "slate",
]);
const VALID_MODES = new Set<ThemeMode>(["light", "dark", "system"]);
const VALID_FONTS = new Set<ThemeFont>(["jakarta", "poppins", "inter", "fira"]);
const VALID_SCALES = new Set<ThemeFontScale>(["sm", "md", "lg"]);
const VALID_RADII = new Set<ThemeRadius>(["sharp", "balanced", "soft"]);

export function sanitizeThemeConfig(input: unknown): Partial<ThemeConfig> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const obj = input as Record<string, unknown>;
  const out: Partial<ThemeConfig> = {};
  if (
    typeof obj.palette === "string" &&
    VALID_PALETTES.has(obj.palette as ThemePalette)
  ) {
    out.palette = obj.palette as ThemePalette;
  }
  if (typeof obj.mode === "string" && VALID_MODES.has(obj.mode as ThemeMode)) {
    out.mode = obj.mode as ThemeMode;
  }
  if (
    typeof obj.fontFamily === "string" &&
    VALID_FONTS.has(obj.fontFamily as ThemeFont)
  ) {
    out.fontFamily = obj.fontFamily as ThemeFont;
  }
  if (
    typeof obj.fontScale === "string" &&
    VALID_SCALES.has(obj.fontScale as ThemeFontScale)
  ) {
    out.fontScale = obj.fontScale as ThemeFontScale;
  }
  if (
    typeof obj.radius === "string" &&
    VALID_RADII.has(obj.radius as ThemeRadius)
  ) {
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
