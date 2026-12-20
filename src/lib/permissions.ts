import type { UserRole } from "@prisma/client";

export type PermissionKey =
  | "dashboard_view"
  | "appointments_view_all"
  | "appointments_view_own"
  | "appointments_create"
  | "appointments_edit"
  | "appointments_cancel"
  | "appointments_confirm"
  | "appointments_whatsapp"
  | "customers_view"
  | "customers_view_phone"
  | "customers_manage"
  | "customers_notes_traits"
  | "services_manage"
  | "staff_manage"
  | "analytics_view"
  | "logs_view"
  | "settings_manage"
  | "data_management";

export type StaffPermissions = Record<PermissionKey, boolean>;

export interface PermissionMeta {
  key: PermissionKey;
  label: string;
  description: string;
}

export interface PermissionGroup {
  id: string;
  label: string;
  permissions: PermissionMeta[];
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    id: "general",
    label: "Genel",
    permissions: [
      {
        key: "dashboard_view",
        label: "Panel Görüntüleme",
        description: "Ana özet paneli ve günlük KPI kartlarını görüntüleyebilir.",
      },
    ],
  },
  {
    id: "appointments",
    label: "Randevular",
    permissions: [
      {
        key: "appointments_view_all",
        label: "Tüm Randevuları Gör",
        description: "İşletmedeki tüm çalışanların randevularını görüntüleyebilir.",
      },
      {
        key: "appointments_view_own",
        label: "Kendi Randevularını Gör",
        description: "Yalnızca kendisine atanmış randevuları görüntüleyebilir.",
      },
      {
        key: "appointments_create",
        label: "Randevu Oluştur",
        description: "Yeni randevu kaydı oluşturabilir.",
      },
      {
        key: "appointments_edit",
        label: "Randevu Düzenle & Ertele",
        description: "Mevcut randevuları güncelleyebilir veya erteleyebilir.",
      },
      {
        key: "appointments_cancel",
        label: "Randevu İptal / Gelmedi",
        description: "Randevuları iptal edebilir veya gelmedi olarak işaretleyebilir.",
      },
      {
        key: "appointments_confirm",
        label: "Onay Merkezi İşlemleri",
        description: "Bekleyen randevuları onaylayabilir ve otomatik tamamlamaları yönetebilir.",
      },
      {
        key: "appointments_whatsapp",
        label: "WhatsApp Hatırlatma",
        description: "Müşterilere tek tıkla WhatsApp teyit mesajı açabilir.",
      },
    ],
  },
  {
    id: "customers",
    label: "Müşteriler",
    permissions: [
      {
        key: "customers_view",
        label: "Müşteri Listesi & Profil",
        description: "Müşteri kartlarını ve randevu geçmişlerini görüntüleyebilir.",
      },
      {
        key: "customers_view_phone",
        label: "Telefon Numarasını Gör",
        description: "Kapalıysa telefon numaraları maskelenmiş gösterilir (0532 *** ** 67).",
      },
      {
        key: "customers_manage",
        label: "Müşteri Ekle / Düzenle / Arşivle",
        description: "Yeni müşteri ekleyebilir, bilgilerini güncelleyebilir veya arşivleyebilir.",
      },
      {
        key: "customers_notes_traits",
        label: "Müşteri Notları & Özellikler",
        description: "Müşteri notlarını, olumlu/olumsuz özelliklerini ve hassasiyetlerini düzenleyebilir.",
      },
    ],
  },
  {
    id: "management",
    label: "Yönetim & Sistem",
    permissions: [
      {
        key: "services_manage",
        label: "Hizmet Yönetimi",
        description: "Hizmet ekleyebilir, düzenleyebilir ve fiyat/süre güncelleyebilir.",
      },
      {
        key: "staff_manage",
        label: "Çalışan & Yetki Yönetimi",
        description: "Çalışan hesaplarını ve yetki matrisini yönetebilir.",
      },
      {
        key: "analytics_view",
        label: "Analitik & Raporlar",
        description: "Gelir, performans ve kayıp riski raporlarını görüntüleyebilir.",
      },
      {
        key: "logs_view",
        label: "Sistem Logları",
        description: "İşletme işlem geçmişi ve denetim kayıtlarını görüntüleyebilir.",
      },
      {
        key: "settings_manage",
        label: "İşletme & Tema Ayarları",
        description: "Çalışma saatleri, WhatsApp şablonları, tema ve randevu motoru ayarlarını düzenleyebilir.",
      },
      {
        key: "data_management",
        label: "Veri Yönetimi",
        description: "Dışa aktarım ve toplu bakım işlemlerini gerçekleştirebilir.",
      },
    ],
  },
];

export const ALL_PERMISSION_KEYS: PermissionKey[] = PERMISSION_GROUPS.flatMap((g) =>
  g.permissions.map((p) => p.key)
);

export const ROLE_LABELS_TR: Record<UserRole, string> = {
  ADMIN: "Yönetici",
  MANAGER: "Müdür",
  STAFF: "Uzman",
};

export const ROLE_DEFAULT_PERMISSIONS: Record<UserRole, StaffPermissions> = {
  ADMIN: {
    dashboard_view: true,
    appointments_view_all: true,
    appointments_view_own: true,
    appointments_create: true,
    appointments_edit: true,
    appointments_cancel: true,
    appointments_confirm: true,
    appointments_whatsapp: true,
    customers_view: true,
    customers_view_phone: true,
    customers_manage: true,
    customers_notes_traits: true,
    services_manage: true,
    staff_manage: true,
    analytics_view: true,
    logs_view: true,
    settings_manage: true,
    data_management: true,
  },
  MANAGER: {
    dashboard_view: true,
    appointments_view_all: true,
    appointments_view_own: true,
    appointments_create: true,
    appointments_edit: true,
    appointments_cancel: true,
    appointments_confirm: true,
    appointments_whatsapp: true,
    customers_view: true,
    customers_view_phone: true,
    customers_manage: true,
    customers_notes_traits: true,
    services_manage: true,
    staff_manage: true,
    analytics_view: true,
    logs_view: true,
    settings_manage: false,
    data_management: false,
  },
  STAFF: {
    dashboard_view: false,
    appointments_view_all: false,
    appointments_view_own: true,
    appointments_create: false,
    appointments_edit: false,
    appointments_cancel: false,
    appointments_confirm: true,
    appointments_whatsapp: false,
    customers_view: true,
    customers_view_phone: false,
    customers_manage: false,
    customers_notes_traits: true,
    services_manage: false,
    staff_manage: false,
    analytics_view: false,
    logs_view: false,
    settings_manage: false,
    data_management: false,
  },
};

export function resolvePermissions(
  role: UserRole,
  overrides: unknown
): StaffPermissions {
  const base = { ...ROLE_DEFAULT_PERMISSIONS[role] };
  if (role === "ADMIN") {
    return base;
  }
  if (overrides && typeof overrides === "object" && !Array.isArray(overrides)) {
    const record = overrides as Record<string, unknown>;
    for (const key of ALL_PERMISSION_KEYS) {
      if (typeof record[key] === "boolean") {
        base[key] = record[key];
      }
    }
  }
  return base;
}

export function hasPermission(
  user: { isSuperAdmin?: boolean; role: UserRole; permissions: StaffPermissions } | null | undefined,
  key: PermissionKey
): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  if (user.role === "ADMIN") return true;
  return Boolean(user.permissions?.[key]);
}
