"use client";

import * as React from "react";
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import { DEFAULT_THEME_CONFIG, type ThemeConfig } from "@/lib/theme";

interface ThemeConfigContextValue {
  themeConfig: ThemeConfig;
  setThemeConfig: (next: Partial<ThemeConfig>) => void;
  replaceThemeConfig: (next: ThemeConfig) => void;
}

const ThemeConfigContext = React.createContext<ThemeConfigContextValue>({
  themeConfig: DEFAULT_THEME_CONFIG,
  setThemeConfig: () => undefined,
  replaceThemeConfig: () => undefined,
});

function ThemeDomSync({ config }: { config: ThemeConfig }) {
  const { setTheme } = useTheme();

  React.useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-palette", config.palette);
    root.setAttribute("data-font", config.fontFamily);
    root.setAttribute("data-font-scale", config.fontScale);
    root.setAttribute("data-radius", config.radius);
  }, [config.palette, config.fontFamily, config.fontScale, config.radius]);

  React.useEffect(() => {
    if (config.mode) {
      setTheme(config.mode);
    }
  }, [config.mode, setTheme]);

  return null;
}

export function ThemeProvider({
  children,
  initialTheme = DEFAULT_THEME_CONFIG,
}: {
  children: React.ReactNode;
  initialTheme?: ThemeConfig;
}) {
  const [config, setConfig] = React.useState<ThemeConfig>(initialTheme);

  const setThemeConfig = React.useCallback((next: Partial<ThemeConfig>) => {
    setConfig((prev) => ({ ...prev, ...next }));
  }, []);

  const replaceThemeConfig = React.useCallback((next: ThemeConfig) => {
    setConfig(next);
  }, []);

  const value = React.useMemo(
    () => ({
      themeConfig: config,
      setThemeConfig,
      replaceThemeConfig,
    }),
    [config, setThemeConfig, replaceThemeConfig]
  );

  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme={initialTheme.mode}
      enableSystem
      disableTransitionOnChange
    >
      <ThemeConfigContext.Provider value={value}>
        <ThemeDomSync config={config} />
        {children}
      </ThemeConfigContext.Provider>
    </NextThemesProvider>
  );
}

export function useThemeConfig() {
  return React.useContext(ThemeConfigContext);
}
