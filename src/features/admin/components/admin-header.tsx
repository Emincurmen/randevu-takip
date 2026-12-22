"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Monitor, Moon, ShieldCheck, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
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
import { StatusBadge } from "@/components/ui-kit/status-badge";

function resolveAdminTitle(pathname: string): string {
  if (pathname === "/admin") return "Platform Genel Bakış";
  if (pathname === "/admin/tenants") return "İşletmeler";
  if (pathname.startsWith("/admin/tenants/")) return "İşletme Detayı";
  if (pathname.startsWith("/admin/plans")) return "Abonelik Planları";
  if (pathname.startsWith("/admin/billing")) return "Faturalar & Ödemeler";
  if (pathname.startsWith("/admin/health")) return "Sistem Sağlığı";
  if (pathname.startsWith("/admin/logs")) return "Platform Logları";
  return "Süper Admin";
}

export function AdminHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme } = useTheme();
  const { setMode } = useThemeConfig();

  const title = resolveAdminTitle(pathname);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      toast.success("Oturumunuz kapatıldı.");
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Çıkış yapılırken bir sorun oluştu.");
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 rounded-t-xl border-b border-border/70 bg-background/85 px-4 backdrop-blur-md supports-[backdrop-filter]:bg-background/75">
      <div className="flex min-w-0 items-center gap-2.5">
        <SidebarTrigger className="-ml-1" aria-label="Menüyü aç/kapat" />
        <Separator orientation="vertical" className="h-4" />
        <span className="truncate text-sm font-medium tracking-tight text-foreground">
          {title}
        </span>
        <StatusBadge tone="neutral" dot={false} className="hidden gap-1 sm:inline-flex">
          <ShieldCheck className="h-3 w-3" />
          Super Admin
        </StatusBadge>
      </div>

      <div className="flex items-center gap-1.5">
        <CommandPalette mode="admin" />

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

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleLogout}
          className="hidden h-8 gap-1.5 text-muted-foreground hover:text-destructive sm:inline-flex"
        >
          <LogOut className="h-3.5 w-3.5" />
          Çıkış
        </Button>
      </div>
    </header>
  );
}
