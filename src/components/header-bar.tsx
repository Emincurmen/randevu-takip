"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { useThemeConfig } from "@/components/theme-provider";
import {
  NotificationCenter,
  type NotificationItem,
} from "@/components/notification-center";
import { pluralizeTr, type TenantTerminology } from "@/lib/terminology";

interface HeaderBarProps {
  terminology: TenantTerminology;
  initialNotifications: NotificationItem[];
  initialUnreadCount: number;
  canRevertAutoComplete: boolean;
}

function resolvePageTitle(
  pathname: string,
  terminology: TenantTerminology
): string {
  if (pathname === "/") return "Panel";
  if (pathname.startsWith("/appointments")) {
    return pluralizeTr(terminology.appointmentLabel);
  }
  if (pathname.startsWith("/customers")) {
    return pluralizeTr(terminology.customerLabel);
  }
  if (pathname.startsWith("/services")) {
    return pluralizeTr(terminology.serviceLabel);
  }
  if (pathname.startsWith("/staff")) return "Çalışanlar & Yetkiler";
  if (pathname.startsWith("/analytics")) return "Analitik";
  if (pathname.startsWith("/logs")) return "Sistem Logları";
  if (pathname.startsWith("/settings")) return "Ayarlar";
  if (pathname.startsWith("/data-management")) return "Veri Yönetimi";
  return "RandevuTakip";
}

export function HeaderBar({
  terminology,
  initialNotifications,
  initialUnreadCount,
  canRevertAutoComplete,
}: HeaderBarProps) {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const { setThemeConfig } = useThemeConfig();

  const title = resolvePageTitle(pathname, terminology);

  const toggleMode = () => {
    const nextMode = resolvedTheme === "dark" ? "light" : "dark";
    setTheme(nextMode);
    setThemeConfig({ mode: nextMode });
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-background/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="flex min-w-0 items-center gap-2.5">
        <SidebarTrigger className="-ml-1" aria-label="Menüyü aç/kapat" />
        <Separator orientation="vertical" className="h-5" />
        <h1 className="truncate text-sm font-semibold tracking-tight text-foreground sm:text-base">
          {title}
        </h1>
      </div>

      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={toggleMode}
          aria-label="Tema modunu değiştir"
        >
          <Sun className="hidden h-4 w-4 dark:block" />
          <Moon className="block h-4 w-4 dark:hidden" />
        </Button>

        <NotificationCenter
          initialItems={initialNotifications}
          initialUnreadCount={initialUnreadCount}
          canRevertAutoComplete={canRevertAutoComplete}
        />
      </div>
    </header>
  );
}
