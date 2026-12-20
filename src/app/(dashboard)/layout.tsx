import { db } from "@/lib/db";
import { requireTenantUser } from "@/lib/auth/guards";
import { getNavGroups } from "@/lib/navigation";
import { hasPermission } from "@/lib/permissions";
import { getTodayDateKey } from "@/lib/scheduling/working-hours";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { HeaderBar } from "@/components/header-bar";
import { ThemeHydrator } from "@/components/theme-hydrator";
import type { NotificationItem } from "@/components/notification-center";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireTenantUser();
  const { tenant } = user;

  const navGroups = getNavGroups(user, tenant.terminology, {
    callModuleEnabled: tenant.callModuleEnabled,
  });

  const todayKey = getTodayDateKey(tenant.timezone);

  const [pendingCount, notifications, unreadCount] = await Promise.all([
    db.appointmentGroup.count({
      where: {
        tenantId: tenant.id,
        date: { gte: todayKey },
        appointments: {
          some: {
            status: "PENDING",
            ...(!hasPermission(user, "appointments_view_all")
              ? { staffId: user.id }
              : {}),
          },
        },
      },
    }),
    db.notification.findMany({
      where: { tenantId: tenant.id },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    db.notification.count({
      where: { tenantId: tenant.id, status: "UNREAD" },
    }),
  ]);

  const initialNotifications: NotificationItem[] = notifications.map((n) => ({
    id: n.id,
    type: n.type,
    groupId: n.groupId,
    title: n.title,
    message: n.message,
    metadata: n.metadata,
    status: n.status,
    resolvedAt: n.resolvedAt?.toISOString() ?? null,
    createdAt: n.createdAt.toISOString(),
  }));

  const canRevertAutoComplete =
    hasPermission(user, "appointments_confirm") ||
    hasPermission(user, "appointments_cancel");

  return (
    <div
      data-palette={user.effectiveTheme.palette}
      data-font={user.effectiveTheme.fontFamily}
      data-font-scale={user.effectiveTheme.fontScale}
      data-radius={user.effectiveTheme.radius}
      className="min-h-screen w-full"
    >
      <ThemeHydrator theme={user.effectiveTheme} />
      <SidebarProvider>
        <AppSidebar
          tenantName={tenant.name}
          businessLabel={tenant.terminology.businessLabel}
          navGroups={navGroups}
          initialPendingCount={pendingCount}
          user={{
            fullName: user.fullName,
            email: user.email,
            role: user.role,
          }}
        />
        <SidebarInset>
          <HeaderBar
            terminology={tenant.terminology}
            initialNotifications={initialNotifications}
            initialUnreadCount={unreadCount}
            canRevertAutoComplete={canRevertAutoComplete}
          />
          <main className="flex-1 p-4 md:p-6">{children}</main>
        </SidebarInset>
      </SidebarProvider>
    </div>
  );
}
