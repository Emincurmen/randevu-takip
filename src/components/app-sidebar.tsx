"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BarChart3,
  BellRing,
  BookUser,
  Calendar,
  CalendarCheck,
  ChevronsUpDown,
  Clock,
  Database,
  History,
  LayoutDashboard,
  LogOut,
  PhoneCall,
  PhoneMissed,
  PieChart,
  ScrollText,
  Settings,
  Sparkles,
  UserCog,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import type { NavGroup, NavIconKey } from "@/lib/navigation";
import { ROLE_LABELS_TR } from "@/lib/permissions";
import { getInitials } from "@/lib/utils";
import type { UserRole } from "@prisma/client";

const ICON_MAP: Record<NavIconKey, React.ComponentType<{ className?: string }>> = {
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

interface AppSidebarProps {
  tenantName: string;
  businessLabel: string;
  navGroups: NavGroup[];
  initialPendingCount: number;
  initialPendingCallbacksCount?: number;
  user: {
    fullName: string;
    email: string;
    role: UserRole;
  };
}

function SidebarNavContent({
  navGroups,
  pendingCount,
  pendingCallbacksCount,
}: {
  navGroups: NavGroup[];
  pendingCount: number;
  pendingCallbacksCount: number;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = searchParams.get("tab");
  const { setOpenMobile, isMobile } = useSidebar();

  const isItemActive = (href: string): boolean => {
    const [targetPath, query] = href.split("?");
    if (query) {
      const targetTab = new URLSearchParams(query).get("tab");
      return pathname === targetPath && currentTab === targetTab;
    }
    if (targetPath === "/") {
      return pathname === "/";
    }
    if (targetPath === "/appointments") {
      return pathname === "/appointments" && !currentTab;
    }
    if (targetPath === "/calls") {
      return pathname === "/calls";
    }
    return pathname === targetPath || pathname.startsWith(`${targetPath}/`);
  };

  return (
    <>
      {navGroups.map((group) => (
        <SidebarGroup key={group.id}>
          <SidebarGroupLabel className="text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground/80">
            {group.label}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {group.items.map((item) => {
                const Icon = ICON_MAP[item.icon];
                const active = isItemActive(item.href);
                return (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      tooltip={item.label}
                    >
                      <Link
                        href={item.href}
                        onClick={() => {
                          if (isMobile) setOpenMobile(false);
                        }}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                    {item.badgeKey === "pendingConfirmations" && pendingCount > 0 ? (
                      <SidebarMenuBadge className="bg-primary/15 text-primary tabular-nums">
                        {pendingCount > 99 ? "99+" : pendingCount}
                      </SidebarMenuBadge>
                    ) : null}
                    {item.badgeKey === "pendingCallbacks" && pendingCallbacksCount > 0 ? (
                      <SidebarMenuBadge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 tabular-nums">
                        {pendingCallbacksCount > 99 ? "99+" : pendingCallbacksCount}
                      </SidebarMenuBadge>
                    ) : null}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}
    </>
  );
}

export function AppSidebar({
  tenantName,
  businessLabel,
  navGroups,
  initialPendingCount,
  initialPendingCallbacksCount = 0,
  user,
}: AppSidebarProps) {
  const router = useRouter();
  const [pendingCount, setPendingCount] = React.useState(initialPendingCount);
  const [pendingCallbacksCount, setPendingCallbacksCount] = React.useState(
    initialPendingCallbacksCount
  );

  React.useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<number>;
      if (typeof custom.detail === "number") {
        setPendingCount(custom.detail);
      }
    };
    const cbHandler = (event: Event) => {
      const custom = event as CustomEvent<number>;
      if (typeof custom.detail === "number") {
        setPendingCallbacksCount(custom.detail);
      }
    };
    window.addEventListener("rt:pending-count", handler);
    window.addEventListener("rt:callbacks-count", cbHandler);
    return () => {
      window.removeEventListener("rt:pending-count", handler);
      window.removeEventListener("rt:callbacks-count", cbHandler);
    };
  }, []);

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
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader className="px-2 pt-3 pb-2">
        <Link
          href="/"
          className="flex items-center gap-2.5 overflow-hidden rounded-lg px-2 py-1.5 transition-colors hover:bg-sidebar-accent/70"
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground shadow-2xs">
            <CalendarCheck className="h-3.5 w-3.5" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
            <span className="truncate text-[13px] font-semibold leading-tight tracking-tight text-sidebar-foreground">
              {tenantName}
            </span>
            <span className="truncate text-[11px] leading-tight text-muted-foreground">
              {businessLabel}
            </span>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <React.Suspense fallback={null}>
          <SidebarNavContent
            navGroups={navGroups}
            pendingCount={pendingCount}
            pendingCallbacksCount={pendingCallbacksCount}
          />
        </React.Suspense>
      </SidebarContent>

      <SidebarFooter className="p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                >
                  <Avatar className="h-8 w-8 rounded-lg">
                    <AvatarFallback className="rounded-lg bg-primary/10 text-xs font-semibold text-primary">
                      {getInitials(user.fullName)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                    <span className="truncate font-medium">{user.fullName}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {ROLE_LABELS_TR[user.role]}
                    </span>
                  </div>
                  <ChevronsUpDown className="ml-auto h-4 w-4 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="w-56 rounded-lg"
                side="top"
                align="start"
                sideOffset={8}
              >
                <DropdownMenuLabel className="p-2 font-normal">
                  <div className="flex flex-col space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold leading-none">
                        {user.fullName}
                      </p>
                      <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                        {ROLE_LABELS_TR[user.role]}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {user.email}
                    </p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Çıkış Yap
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
