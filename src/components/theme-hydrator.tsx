"use client";

import * as React from "react";
import { useThemeConfig } from "@/components/theme-provider";
import type { ThemeConfig } from "@/lib/theme";

/**
 * Syncs the authenticated tenant/user effective theme onto <html> without FOUC.
 */
export function ThemeHydrator({ theme }: { theme: ThemeConfig }) {
  const { replaceThemeConfig } = useThemeConfig();

  React.useEffect(() => {
    replaceThemeConfig(theme);
  }, [theme, replaceThemeConfig]);

  return null;
}
