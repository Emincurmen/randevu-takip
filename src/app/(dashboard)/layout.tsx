import { db } from "@/lib/db";
import { requireTenantUser } from "@/lib/auth/guards";
import { getNavGroups } from "@/lib/navigation";
import { hasPermission } from "@/lib/permissions";
import { getTodayDateKey } from "@/lib/scheduling/working-hours";
import { countPendingCallbacks } from "@/lib/santral/appointment-calls";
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

  const [pendingCount, notifications, unreadCount, pendingCallbacksCount] = await Promise.all([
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
    tenant.callModuleEnabled
      ? countPendingCallbacks(tenant.id).catch(() => 0)
      : Promise.resolve(0),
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

  const canCreateAppointment = hasPermission(user, "appointments_create");
  const canManageCustomers = hasPermission(user, "customers_manage");

  return (
    <>
      <ThemeHydrator userId={user.id} theme={user.effectiveTheme} />
      <SidebarProvider>
        <AppSidebar
          tenantName={tenant.name}
          businessLabel={tenant.terminology.businessLabel}
          navGroups={navGroups}
          initialPendingCount={pendingCount}
          initialPendingCallbacksCount={pendingCallbacksCount}
          user={{
            fullName: user.fullName,
            email: user.email,
            role: user.role,
          }}
        />
        <SidebarInset className="min-w-0">
          <HeaderBar
            terminology={tenant.terminology}
            navGroups={navGroups}
            canCreateAppointment={canCreateAppointment}
            canManageCustomers={canManageCustomers}
            initialNotifications={initialNotifications}
            initialUnreadCount={unreadCount}
            canRevertAutoComplete={canRevertAutoComplete}
          />
          <div className="flex-1 p-4 md:p-6 lg:p-7">
            <div className="mx-auto w-full max-w-[1440px]">{children}</div>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </>
  );
}
