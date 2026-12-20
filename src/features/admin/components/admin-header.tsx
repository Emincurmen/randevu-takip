"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Moon, ShieldCheck, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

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
  const { resolvedTheme, setTheme } = useTheme();

  const title = resolveAdminTitle(pathname);

  const toggleMode = () => {
    const nextMode = resolvedTheme === "dark" ? "light" : "dark";
    setTheme(nextMode);
  };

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
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-background/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="flex min-w-0 items-center gap-2.5">
        <SidebarTrigger className="-ml-1" aria-label="Menüyü aç/kapat" />
        <Separator orientation="vertical" className="h-5" />
        <h1 className="truncate text-sm font-semibold tracking-tight text-foreground sm:text-base">
          {title}
        </h1>
        <Badge
          variant="outline"
          className="hidden gap-1 border-foreground/20 text-[11px] font-medium sm:inline-flex"
        >
          <ShieldCheck className="h-3 w-3" />
          Super Admin
        </Badge>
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
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleLogout}
          className="hidden gap-1.5 text-muted-foreground hover:text-destructive sm:inline-flex"
        >
          <LogOut className="h-4 w-4" />
          Çıkış
        </Button>
      </div>
    </header>
  );
}
