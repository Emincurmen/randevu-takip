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
  | "database";

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: NavIconKey;
  badgeKey?: "pendingConfirmations";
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
  void options;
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
