"use client";

import * as React from "react";
import { useThemeConfig } from "@/components/theme-provider";
import type { ThemeConfig } from "@/lib/theme";

/**
 * Syncs the authenticated user's effective theme onto <html> strictly when
 * identity or serialized server theme actually changes, preventing RSC refreshes
 * from reverting an active local dark/light toggle or live preview.
 */
export function ThemeHydrator({
  userId,
  theme,
}: {
  userId: string;
  theme: ThemeConfig;
}) {
  const { hydrateFromServer } = useThemeConfig();
  const signature = JSON.stringify(theme);

  React.useEffect(() => {
    hydrateFromServer(userId, JSON.parse(signature) as ThemeConfig);
  }, [userId, signature, hydrateFromServer]);

  return null;
}
