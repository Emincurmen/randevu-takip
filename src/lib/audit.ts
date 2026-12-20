import type { Prisma } from "@prisma/client";
import { db, type DbOrTx } from "@/lib/db";

export const ACTIVITY_ACTION_LABELS_TR: Record<string, string> = {
  auth_login: "Giriş Yapıldı",
  auth_logout: "Çıkış Yapıldı",
  appointment_created: "Randevu Oluşturuldu",
  appointment_updated: "Randevu Güncellendi",
  appointment_confirmed: "Randevu Onaylandı",
  appointment_completed: "Randevu Tamamlandı",
  appointment_auto_completed: "Otomatik Tamamlandı",
  appointment_cancelled: "Randevu İptal Edildi",
  appointment_no_show: "Gelmedi İşaretlendi",
  appointment_rescheduled: "Randevu Ertelendi",
  appointment_whatsapp_sent: "WhatsApp Hatırlatma",
  customer_created: "Müşteri Eklendi",
  customer_updated: "Müşteri Güncellendi",
  customer_archived: "Müşteri Arşivlendi",
  customer_restored: "Müşteri Geri Yüklendi",
  customer_note_added: "Müşteri Notu Eklendi",
  customer_note_deleted: "Müşteri Notu Silindi",
  service_created: "Hizmet Eklendi",
  service_updated: "Hizmet Güncellendi",
  service_deleted: "Hizmet Silindi",
  staff_created: "Çalışan Eklendi",
  staff_updated: "Çalışan Güncellendi",
  staff_deactivated: "Çalışan Pasife Alındı",
  staff_password_reset: "Şifre Sıfırlandı",
  settings_updated: "Ayarlar Güncellendi",
  theme_updated: "Tema Güncellendi",
  notification_acknowledged: "Bildirim Onaylandı",
  notification_reverted: "Otomatik Tamamlama Geri Alındı",
  data_exported: "Veri Dışa Aktarıldı",
  tenant_created: "İşletme Oluşturuldu",
  tenant_updated: "İşletme Güncellendi",
  tenant_suspended: "İşletme Askıya Alındı",
  tenant_reactivated: "İşletme Aktifleştirildi",
  subscription_updated: "Abonelik Güncellendi",
  invoice_created: "Fatura Oluşturuldu",
  invoice_updated: "Fatura Güncellendi",
  plan_updated: "Paket Güncellendi",
  call_settings_updated: "Arama Ayarları Güncellendi",
};

export interface LogActivityParams {
  tenantId?: string | null;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  targetLabel: string;
  description: string;
  metadata?: Prisma.InputJsonValue;
}

export async function logActivity(
  params: LogActivityParams,
  tx?: DbOrTx
): Promise<void> {
  const client = tx ?? db;
  await client.activityLog.create({
    data: {
      tenantId: params.tenantId ?? null,
      actorId: params.actorId,
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      targetLabel: params.targetLabel,
      description: params.description,
      metadata: params.metadata,
    },
  });
}
