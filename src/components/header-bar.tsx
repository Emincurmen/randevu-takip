"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { useThemeConfig } from "@/components/theme-provider";
import { CommandPalette } from "@/components/ui-kit/command-palette";
import {
  NotificationCenter,
  type NotificationItem,
} from "@/components/notification-center";
import type { NavGroup } from "@/lib/navigation";
import { pluralizeTr, type TenantTerminology } from "@/lib/terminology";

interface HeaderBarProps {
  terminology: TenantTerminology;
  navGroups: NavGroup[];
  canCreateAppointment: boolean;
  canManageCustomers: boolean;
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
  navGroups,
  canCreateAppointment,
  canManageCustomers,
  initialNotifications,
  initialUnreadCount,
  canRevertAutoComplete,
}: HeaderBarProps) {
  const pathname = usePathname();
  const { theme } = useTheme();
  const { setMode } = useThemeConfig();

  const title = resolvePageTitle(pathname, terminology);

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 rounded-t-xl border-b border-border/70 bg-background/85 px-4 backdrop-blur-md supports-[backdrop-filter]:bg-background/75">
      <div className="flex min-w-0 items-center gap-2.5">
        <SidebarTrigger className="-ml-1" aria-label="Menüyü aç/kapat" />
        <Separator orientation="vertical" className="h-4" />
        <span className="truncate text-sm font-medium tracking-tight text-foreground">
          {title}
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        <CommandPalette
          mode="tenant"
          navGroups={navGroups}
          canCreateAppointment={canCreateAppointment}
          canManageCustomers={canManageCustomers}
        />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Görünüm modunu seç"
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
            >
              <Sun className="hidden h-4 w-4 dark:block" />
              <Moon className="block h-4 w-4 dark:hidden" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            <DropdownMenuItem
              onClick={() => setMode("light", { persist: true })}
              className="gap-2"
            >
              <Sun className="h-4 w-4" />
              <span>Açık</span>
              {theme === "light" ? (
                <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />
              ) : null}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => setMode("dark", { persist: true })}
              className="gap-2"
            >
              <Moon className="h-4 w-4" />
              <span>Koyu</span>
              {theme === "dark" ? (
                <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />
              ) : null}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => setMode("system", { persist: true })}
              className="gap-2"
            >
              <Monitor className="h-4 w-4" />
              <span>Sistem</span>
              {theme === "system" ? (
                <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />
              ) : null}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <NotificationCenter
          initialItems={initialNotifications}
          initialUnreadCount={initialUnreadCount}
          canRevertAutoComplete={canRevertAutoComplete}
        />
      </div>
    </header>
  );
}
