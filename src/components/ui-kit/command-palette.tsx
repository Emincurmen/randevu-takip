"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  BellRing,
  BookUser,
  Building2,
  Calendar,
  CalendarPlus,
  Clock,
  Database,
  History,
  Layers,
  LayoutDashboard,
  Monitor,
  Moon,
  Palette,
  PhoneCall,
  PhoneMissed,
  PieChart,
  Receipt,
  ScrollText,
  Search,
  Settings,
  Sparkles,
  Sun,
  UserCog,
  UserPlus,
  Users,
} from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { useThemeConfig } from "@/components/theme-provider";
import type { NavGroup, NavIconKey } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const TENANT_ICON_MAP: Record<
  NavIconKey,
  React.ComponentType<{ className?: string }>
> = {
  dashboard: LayoutDashboard,
  customers: Users,
  calendar: Calendar,
  clock: Clock,
  "bell-ring": BellRing,
  history: History,
  services: Sparkles,
  staff: UserCog,
  analytics: BarChart3,
  logs: ScrollText,
  settings: Settings,
  database: Database,
  "phone-call": PhoneCall,
  "phone-missed": PhoneMissed,
  "pie-chart": PieChart,
  "book-user": BookUser,
};

const ADMIN_ROUTES = [
  { href: "/admin", label: "Platform Genel Bakış", icon: LayoutDashboard },
  { href: "/admin/tenants", label: "İşletmeler", icon: Building2 },
  { href: "/admin/plans", label: "Abonelik Planları", icon: Layers },
  { href: "/admin/billing", label: "Faturalar & Ödemeler", icon: Receipt },
  { href: "/admin/health", label: "Sistem Sağlığı", icon: Activity },
  { href: "/admin/logs", label: "Platform Logları", icon: ScrollText },
];

interface CommandPaletteProps {
  mode: "tenant" | "admin";
  navGroups?: NavGroup[];
  canCreateAppointment?: boolean;
  canManageCustomers?: boolean;
  className?: string;
}

export function CommandPalette({
  mode,
  navGroups = [],
  canCreateAppointment = false,
  canManageCustomers = false,
  className,
}: CommandPaletteProps) {
  const router = useRouter();
  const { setMode } = useThemeConfig();
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const run = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex h-8 items-center gap-2 rounded-lg border border-border bg-muted/40 px-2.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          "sm:min-w-[190px] sm:justify-between md:min-w-[230px]",
          className
        )}
        aria-label="Hızlı komut menüsünü aç"
      >
        <span className="inline-flex items-center gap-2">
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">Hızlı ara veya git...</span>
        </span>
        <kbd className="pointer-events-none hidden h-5 items-center gap-0.5 rounded border border-border/80 bg-background px-1.5 font-mono text-[10px] font-medium text-muted-foreground sm:inline-flex">
          ⌘K
        </kbd>
      </button>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Hızlı Komut Menüsü"
        description="Sayfalar, hızlı işlemler ve görünüm ayarları arasında geçiş yapın."
        className="max-w-lg"
      >
        <Command>
          <CommandInput placeholder="Sayfa, işlem veya tema ara..." />
          <CommandList>
            <CommandEmpty>Eşleşen sonuç bulunamadı.</CommandEmpty>

            {mode === "tenant" ? (
              <>
                {(canCreateAppointment || canManageCustomers) ? (
                  <CommandGroup heading="Hızlı İşlemler">
                    {canCreateAppointment ? (
                      <CommandItem
                        onSelect={() => run(() => router.push("/appointments?new=1"))}
                      >
                        <CalendarPlus />
                        <span>Yeni Randevu Oluştur</span>
                        <CommandShortcut>Hızlı</CommandShortcut>
                      </CommandItem>
                    ) : null}
                    {canManageCustomers ? (
                      <CommandItem
                        onSelect={() => run(() => router.push("/customers"))}
                      >
                        <UserPlus />
                        <span>Müşteriler Ekranına Git</span>
                      </CommandItem>
                    ) : null}
                    <CommandItem
                      onSelect={() => run(() => router.push("/settings?tab=theme"))}
                    >
                      <Palette />
                      <span>Tema Stüdyosunu Aç</span>
                    </CommandItem>
                  </CommandGroup>
                ) : null}

                {navGroups.map((group) => (
                  <CommandGroup key={group.id} heading={group.label}>
                    {group.items.map((item) => {
                      const Icon = TENANT_ICON_MAP[item.icon];
                      return (
                        <CommandItem
                          key={item.id}
                          onSelect={() => run(() => router.push(item.href))}
                        >
                          <Icon />
                          <span>{item.label}</span>
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                ))}
              </>
            ) : (
              <CommandGroup heading="Süper Admin Sayfaları">
                {ADMIN_ROUTES.map((route) => {
                  const Icon = route.icon;
                  return (
                    <CommandItem
                      key={route.href}
                      onSelect={() => run(() => router.push(route.href))}
                    >
                      <Icon />
                      <span>{route.label}</span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}

            <CommandSeparator />

            <CommandGroup heading="Görünüm Modu">
              <CommandItem
                onSelect={() => run(() => setMode("light", { persist: true }))}
              >
                <Sun />
                <span>Açık Tema</span>
              </CommandItem>
              <CommandItem
                onSelect={() => run(() => setMode("dark", { persist: true }))}
              >
                <Moon />
                <span>Koyu Tema</span>
              </CommandItem>
              <CommandItem
                onSelect={() => run(() => setMode("system", { persist: true }))}
              >
                <Monitor />
                <span>Sistem Varsayılanı</span>
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
