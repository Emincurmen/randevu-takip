import type { UserRole } from "@prisma/client";
import { hasPermission, type StaffPermissions } from "@/lib/permissions";
import { pluralizeTr, type TenantTerminology } from "@/lib/terminology";

export type NavIconKey =
  | "dashboard"
  | "customers"
  | "calendar"
  | "clock"
  | "bell-ring"
  | "history"
  | "services"
  | "staff"
  | "analytics"
  | "logs"
  | "settings"
  | "database"
  | "phone-call"
  | "phone-missed"
  | "pie-chart"
  | "book-user";

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: NavIconKey;
  badgeKey?: "pendingConfirmations" | "pendingCallbacks";
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

export function getNavGroups(
  user: { isSuperAdmin?: boolean; role: UserRole; permissions: StaffPermissions },
  terminology: TenantTerminology,
  options?: { callModuleEnabled?: boolean }
): NavGroup[] {
  const groups: NavGroup[] = [];

  const operationItems: NavItem[] = [];
  if (hasPermission(user, "dashboard_view")) {
    operationItems.push({
      id: "dashboard",
      label: "Panel",
      href: "/",
      icon: "dashboard",
    });
  }
  if (hasPermission(user, "customers_view")) {
    operationItems.push({
      id: "customers",
      label: pluralizeTr(terminology.customerLabel),
      href: "/customers",
      icon: "customers",
    });
  }
  if (operationItems.length > 0) {
    groups.push({ id: "operation", label: "Operasyon", items: operationItems });
  }

  const canSeeAppointments =
    hasPermission(user, "appointments_view_all") ||
    hasPermission(user, "appointments_view_own");
  if (canSeeAppointments) {
    groups.push({
      id: "appointments",
      label: pluralizeTr(terminology.appointmentLabel),
      items: [
        {
          id: "appointments-calendar",
          label: `${terminology.appointmentLabel} Takvimi`,
          href: "/appointments",
          icon: "calendar",
        },
        {
          id: "appointments-today",
          label: `Günün ${pluralizeTr(terminology.appointmentLabel).replace("Randevular", "Randevuları")}`,
          href: "/appointments?tab=today",
          icon: "clock",
        },
        {
          id: "appointments-pending",
          label: "Onay Bekleyenler",
          href: "/appointments?tab=pending",
          icon: "bell-ring",
          badgeKey: "pendingConfirmations",
        },
        {
          id: "appointments-history",
          label: `Geçmiş ${pluralizeTr(terminology.appointmentLabel)}`,
          href: "/appointments?tab=history",
          icon: "history",
        },
      ],
    });
  }

  if (options?.callModuleEnabled) {
    const callItems: NavItem[] = [];
    const canSeeCalls =
      hasPermission(user, "appointments_view_all") ||
      hasPermission(user, "appointments_confirm") ||
      hasPermission(user, "settings_manage") ||
      hasPermission(user, "analytics_view");

    if (canSeeCalls) {
      callItems.push({
        id: "calls-list",
        label: "Aramalar",
        href: "/calls",
        icon: "phone-call",
      });
      callItems.push({
        id: "calls-callbacks",
        label: "Geri Aranacaklar",
        href: "/calls/callbacks",
        icon: "phone-missed",
        badgeKey: "pendingCallbacks",
      });
    }
    if (
      hasPermission(user, "analytics_view") ||
      hasPermission(user, "settings_manage") ||
      hasPermission(user, "appointments_view_all")
    ) {
      callItems.push({
        id: "calls-reports",
        label: "Tuşlama Raporu",
        href: "/calls/reports",
        icon: "pie-chart",
      });
    }
    if (
      hasPermission(user, "customers_view") ||
      hasPermission(user, "settings_manage")
    ) {
      callItems.push({
        id: "calls-contacts",
        label: "Arama Kişileri",
        href: "/calls/contacts",
        icon: "book-user",
      });
    }
    if (callItems.length > 0) {
      groups.push({ id: "calls", label: "Otomatik Arama", items: callItems });
    }
  }

  const mgmtItems: NavItem[] = [];
  if (hasPermission(user, "services_manage")) {
    mgmtItems.push({
      id: "services",
      label: pluralizeTr(terminology.serviceLabel),
      href: "/services",
      icon: "services",
    });
  }
  if (hasPermission(user, "staff_manage")) {
    mgmtItems.push({
      id: "staff",
      label: "Çalışanlar & Yetkiler",
      href: "/staff",
      icon: "staff",
    });
  }
  if (hasPermission(user, "analytics_view")) {
    mgmtItems.push({
      id: "analytics",
      label: "Analitik",
      href: "/analytics",
      icon: "analytics",
    });
  }
  if (hasPermission(user, "logs_view")) {
    mgmtItems.push({
      id: "logs",
      label: "Sistem Logları",
      href: "/logs",
      icon: "logs",
    });
  }
  if (hasPermission(user, "settings_manage")) {
    mgmtItems.push({
      id: "settings",
      label: "Ayarlar",
      href: "/settings",
      icon: "settings",
    });
  }
  if (hasPermission(user, "data_management")) {
    mgmtItems.push({
      id: "data-management",
      label: "Veri Yönetimi",
      href: "/data-management",
      icon: "database",
    });
  }

  if (mgmtItems.length > 0) {
    groups.push({ id: "management", label: "Yönetim", items: mgmtItems });
  }

  return groups;
}
