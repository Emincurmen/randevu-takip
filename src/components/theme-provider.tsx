"use client";

import * as React from "react";
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import {
  DEFAULT_THEME_CONFIG,
  THEME_STORAGE_KEY,
  sanitizeThemeConfig,
  type ThemeConfig,
  type ThemeMode,
} from "@/lib/theme";
import { saveQuickThemeModeAction } from "@/lib/actions/settings";

interface SetModeOptions {
  persist?: boolean;
}

interface ThemeConfigContextValue {
  themeConfig: ThemeConfig;
  setThemeConfig: (next: Partial<ThemeConfig>) => void;
  replaceThemeConfig: (next: ThemeConfig) => void;
  setMode: (mode: ThemeMode, options?: SetModeOptions) => void;
  hydrateFromServer: (userId: string, serverTheme: ThemeConfig) => void;
}

const ThemeConfigContext = React.createContext<ThemeConfigContextValue>({
  themeConfig: DEFAULT_THEME_CONFIG,
  setThemeConfig: () => undefined,
  replaceThemeConfig: () => undefined,
  setMode: () => undefined,
  hydrateFromServer: () => undefined,
});

function writeStorage(config: ThemeConfig) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage access errors (private browsing, etc.)
  }
}

function applyAttributes(config: ThemeConfig) {
  const root = document.documentElement;
  root.setAttribute("data-palette", config.palette);
  root.setAttribute("data-font", config.fontFamily);
  root.setAttribute("data-font-scale", config.fontScale);
  root.setAttribute("data-radius", config.radius);
}

function ThemeDomSync({
  config,
  pendingModeRef,
}: {
  config: ThemeConfig;
  pendingModeRef: React.MutableRefObject<ThemeMode | null>;
}) {
  const { setTheme } = useTheme();

  React.useLayoutEffect(() => {
    applyAttributes(config);
    writeStorage(config);
  }, [config]);

  React.useEffect(() => {
    if (pendingModeRef.current) {
      const target = pendingModeRef.current;
      pendingModeRef.current = null;
      setTheme(target);
    }
  }, [config.mode, pendingModeRef, setTheme]);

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
  const lastHydratedRef = React.useRef<{
    userId: string;
    signature: string;
  } | null>(null);
  const localModeOverrideAtRef = React.useRef<number>(0);
  const pendingModeRef = React.useRef<ThemeMode | null>(null);

  // Sync client state after hydration with any persisted presentation cache
  // so unauthenticated routes (e.g. /login) stay consistent without hydration mismatch.
  React.useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled || lastHydratedRef.current) return;
      try {
        const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
        if (!raw) return;
        const parsed = sanitizeThemeConfig(JSON.parse(raw));
        if (Object.keys(parsed).length === 0) return;
        setConfig((prev) => ({ ...prev, ...parsed }));
      } catch {
        // Ignore malformed cache
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setThemeConfig = React.useCallback((next: Partial<ThemeConfig>) => {
    if (next.mode) {
      pendingModeRef.current = next.mode;
      localModeOverrideAtRef.current = Date.now();
    }
    setConfig((prev) => {
      const updated = { ...prev, ...next };
      applyAttributes(updated);
      writeStorage(updated);
      return updated;
    });
  }, []);

  const replaceThemeConfig = React.useCallback((next: ThemeConfig) => {
    pendingModeRef.current = next.mode;
    setConfig(next);
    applyAttributes(next);
    writeStorage(next);
  }, []);

  const setMode = React.useCallback(
    (mode: ThemeMode, options?: SetModeOptions) => {
      pendingModeRef.current = mode;
      localModeOverrideAtRef.current = Date.now();
      setConfig((prev) => {
        const updated = { ...prev, mode };
        writeStorage(updated);
        return updated;
      });
      if (options?.persist) {
        void saveQuickThemeModeAction(mode).catch(() => undefined);
      }
    },
    []
  );

  const hydrateFromServer = React.useCallback(
    (userId: string, serverTheme: ThemeConfig) => {
      const signature = JSON.stringify(serverTheme);
      const prev = lastHydratedRef.current;
      if (prev && prev.userId === userId && prev.signature === signature) {
        return;
      }

      const isSameUser = prev?.userId === userId;
      const withinLocalToggleGrace =
        isSameUser && Date.now() - localModeOverrideAtRef.current < 4000;

      lastHydratedRef.current = { userId, signature };

      setConfig((current) => {
        const next: ThemeConfig = withinLocalToggleGrace
          ? { ...serverTheme, mode: current.mode }
          : serverTheme;
        if (!withinLocalToggleGrace) {
          pendingModeRef.current = next.mode;
        }
        applyAttributes(next);
        writeStorage(next);
        return next;
      });
    },
    []
  );

  const value = React.useMemo(
    () => ({
      themeConfig: config,
      setThemeConfig,
      replaceThemeConfig,
      setMode,
      hydrateFromServer,
    }),
    [config, setThemeConfig, replaceThemeConfig, setMode, hydrateFromServer]
  );

  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme={initialTheme.mode}
      enableSystem
      disableTransitionOnChange
      storageKey="rt-color-mode"
    >
      <ThemeConfigContext.Provider value={value}>
        <ThemeDomSync config={config} pendingModeRef={pendingModeRef} />
        {children}
      </ThemeConfigContext.Provider>
    </NextThemesProvider>
  );
}

export function useThemeConfig() {
  return React.useContext(ThemeConfigContext);
}
