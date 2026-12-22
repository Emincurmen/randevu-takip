"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/audit";
import { assertPermission } from "@/lib/auth/guards";
import { getSessionUser } from "@/lib/auth/session";
import { resolveThemeConfig, sanitizeThemeConfig, type ThemeConfig, type ThemeMode } from "@/lib/theme";
import { DEFAULT_WORKING_HOURS } from "@/lib/scheduling/working-hours";
import {
  bookingSettingsSchema,
  callIntegrationSchema,
  generalSettingsSchema,
  hoursEngineSettingsSchema,
  themeConfigSchema,
  whatsappSettingsSchema,
  type BookingSettingsInput,
  type CallIntegrationInput,
  type GeneralSettingsInput,
  type HoursEngineSettingsInput,
  type ThemeConfigInput,
  type WhatsappSettingsInput,
} from "@/lib/schemas/settings";

export type ActionResult<T = void> =
  | ({ ok: true } & (T extends void ? { data?: undefined } : { data: T }))
  | { ok: false; error: string };

async function getTenantUser() {
  const user = await getSessionUser();
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return { ok: false as const, error: "Oturum açmanız gerekiyor." };
  }
  return { ok: true as const, user, tenantId: user.tenantId };
}

async function getAuthorizedSettingsActor() {
  const base = await getTenantUser();
  if (!base.ok) return base;
  const perm = assertPermission(base.user, "settings_manage");
  if (!perm.ok) return { ok: false as const, error: perm.error };
  return base;
}

export async function updateGeneralSettingsAction(
  input: GeneralSettingsInput
): Promise<ActionResult> {
  const auth = await getAuthorizedSettingsActor();
  if (!auth.ok) return auth;
  const { user: actor, tenantId } = auth;

  const parsed = generalSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Form bilgilerini kontrol ediniz.",
    };
  }
  const data = parsed.data;

  try {
    const before = await db.tenant.findUnique({
      where: { id: tenantId },
      select: {
        name: true,
        phone: true,
        email: true,
        address: true,
        timezone: true,
        currency: true,
        businessType: true,
        terminology: true,
      },
    });
    if (!before) return { ok: false, error: "İşletme kaydı bulunamadı." };

    await db.$transaction(async (tx) => {
      await tx.tenant.update({
        where: { id: tenantId },
        data: {
          name: data.name,
          phone: data.phone,
          email: data.email,
          address: data.address,
          timezone: data.timezone,
          currency: data.currency,
          businessType: data.businessType,
          terminology: data.terminology,
        },
      });

      await logActivity(
        {
          tenantId,
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: "settings_updated",
          targetType: "tenant",
          targetId: tenantId,
          targetLabel: data.name,
          description: "Genel işletme bilgileri ve sektör terminolojisi güncellendi.",
          metadata: {
            section: "general",
            before: before as unknown as Prisma.InputJsonValue,
            after: data as unknown as Prisma.InputJsonValue,
          },
        },
        tx
      );
    });

    revalidatePath("/settings");
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    console.error("[updateGeneralSettingsAction]", err);
    return { ok: false, error: "Genel ayarlar kaydedilirken bir hata oluştu." };
  }
}

export async function updateHoursEngineSettingsAction(
  input: HoursEngineSettingsInput
): Promise<ActionResult> {
  const auth = await getAuthorizedSettingsActor();
  if (!auth.ok) return auth;
  const { user: actor, tenantId } = auth;

  const parsed = hoursEngineSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Çalışma saatleri veya motor parametreleri geçersiz.",
    };
  }
  const data = parsed.data;

  try {
    const before = await db.tenantSettings.findUnique({
      where: { tenantId },
      select: {
        workingHours: true,
        serviceRecoveryMinutes: true,
        schedulingSlotMinutes: true,
        crossStaffTransitionMinutes: true,
        autoCompleteEnabled: true,
        autoCompleteGraceMinutes: true,
      },
    });

    await db.$transaction(async (tx) => {
      await tx.tenantSettings.upsert({
        where: { tenantId },
        create: {
          tenantId,
          workingHours: data.workingHours,
          serviceRecoveryMinutes: data.serviceRecoveryMinutes,
          schedulingSlotMinutes: data.schedulingSlotMinutes,
          crossStaffTransitionMinutes: data.crossStaffTransitionMinutes,
          autoCompleteEnabled: data.autoCompleteEnabled,
          autoCompleteGraceMinutes: data.autoCompleteGraceMinutes,
          themeConfig: {},
          updatedById: actor.id,
        },
        update: {
          workingHours: data.workingHours,
          serviceRecoveryMinutes: data.serviceRecoveryMinutes,
          schedulingSlotMinutes: data.schedulingSlotMinutes,
          crossStaffTransitionMinutes: data.crossStaffTransitionMinutes,
          autoCompleteEnabled: data.autoCompleteEnabled,
          autoCompleteGraceMinutes: data.autoCompleteGraceMinutes,
          updatedById: actor.id,
        },
      });

      await logActivity(
        {
          tenantId,
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: "settings_updated",
          targetType: "settings",
          targetId: tenantId,
          targetLabel: "Çalışma Saatleri & Motor",
          description: "Çalışma saatleri, planlama ve otomatik tamamlama ayarları güncellendi.",
          metadata: {
            section: "hours_engine",
            before: (before ?? {}) as unknown as Prisma.InputJsonValue,
            after: data as unknown as Prisma.InputJsonValue,
          },
        },
        tx
      );
    });

    revalidatePath("/settings");
    revalidatePath("/appointments");
    return { ok: true };
  } catch (err) {
    console.error("[updateHoursEngineSettingsAction]", err);
    return { ok: false, error: "Çalışma saatleri kaydedilirken bir hata oluştu." };
  }
}

export async function saveTenantThemeAction(
  input: ThemeConfigInput
): Promise<ActionResult> {
  const auth = await getAuthorizedSettingsActor();
  if (!auth.ok) return auth;
  const { user: actor, tenantId } = auth;

  const parsed = themeConfigSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Geçersiz tema ayarları." };
  }
  const data = parsed.data;

  try {
    const before = await db.tenantSettings.findUnique({
      where: { tenantId },
      select: { themeConfig: true },
    });

    await db.$transaction(async (tx) => {
      await tx.tenantSettings.upsert({
        where: { tenantId },
        create: {
          tenantId,
          workingHours: DEFAULT_WORKING_HOURS as unknown as Prisma.InputJsonValue,
          themeConfig: data,
          updatedById: actor.id,
        },
        update: {
          themeConfig: data,
          updatedById: actor.id,
        },
      });

      await logActivity(
        {
          tenantId,
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: "theme_updated",
          targetType: "settings",
          targetId: tenantId,
          targetLabel: "İşletme Varsayılan Teması",
          description: `İşletme varsayılan teması güncellendi (${data.palette} / ${data.mode}).`,
          metadata: {
            scope: "tenant",
            before: (before?.themeConfig ?? {}) as Prisma.InputJsonValue,
            after: data,
          },
        },
        tx
      );
    });

    revalidatePath("/settings");
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    console.error("[saveTenantThemeAction]", err);
    return { ok: false, error: "İşletme teması kaydedilirken bir hata oluştu." };
  }
}

export async function saveUserThemeOverrideAction(
  input: ThemeConfigInput
): Promise<ActionResult> {
  const auth = await getTenantUser();
  if (!auth.ok) return auth;
  const { user: actor, tenantId } = auth;

  const parsed = themeConfigSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Geçersiz tema ayarları." };
  }
  const data = parsed.data;

  try {
    await db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: actor.id },
        data: { themeOverride: data },
      });

      await logActivity(
        {
          tenantId,
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: "theme_updated",
          targetType: "user",
          targetId: actor.id,
          targetLabel: actor.fullName,
          description: `${actor.fullName} kişisel tema tercihini güncelledi (${data.palette} / ${data.mode}).`,
          metadata: { scope: "user", after: data },
        },
        tx
      );
    });

    revalidatePath("/settings");
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    console.error("[saveUserThemeOverrideAction]", err);
    return { ok: false, error: "Kişisel tema kaydedilirken bir hata oluştu." };
  }
}

export async function resetUserThemeOverrideAction(): Promise<
  ActionResult<{ themeConfig: ThemeConfig }>
> {
  const auth = await getTenantUser();
  if (!auth.ok) return auth;
  const { user: actor, tenantId } = auth;

  try {
    const settings = await db.tenantSettings.findUnique({
      where: { tenantId },
      select: { themeConfig: true },
    });

    await db.user.update({
      where: { id: actor.id },
      data: { themeOverride: Prisma.DbNull },
    });

    revalidatePath("/settings");
    revalidatePath("/", "layout");
    return {
      ok: true,
      data: { themeConfig: resolveThemeConfig(settings?.themeConfig) },
    };
  } catch (err) {
    console.error("[resetUserThemeOverrideAction]", err);
    return { ok: false, error: "Kişisel tema sıfırlanırken bir hata oluştu." };
  }
}

export async function saveQuickThemeModeAction(
  mode: ThemeMode
): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) {
    return { ok: false, error: "Oturum açmanız gerekiyor." };
  }

  if (mode !== "light" && mode !== "dark" && mode !== "system") {
    return { ok: false, error: "Geçersiz görünüm modu." };
  }

  try {
    const existing = user.themeOverride
      ? sanitizeThemeConfig(user.themeOverride)
      : {};
    const merged = { ...existing, mode };

    await db.user.update({
      where: { id: user.id },
      data: { themeOverride: merged as Prisma.InputJsonValue },
    });

    // Intentionally omit revalidatePath so active dialogs/popovers never flicker or close on mode switch.
    return { ok: true };
  } catch (err) {
    console.error("[saveQuickThemeModeAction]", err);
    return { ok: false, error: "Tema modu kaydedilemedi." };
  }
}

export async function updateWhatsappSettingsAction(
  input: WhatsappSettingsInput
): Promise<ActionResult> {
  const auth = await getAuthorizedSettingsActor();
  if (!auth.ok) return auth;
  const { user: actor, tenantId } = auth;

  const parsed = whatsappSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Şablon ayarlarını kontrol ediniz.",
    };
  }
  const data = parsed.data;

  try {
    const before = await db.tenantSettings.findUnique({
      where: { tenantId },
      select: {
        whatsappDefaultTemplateId: true,
        whatsappCustomTemplate: true,
      },
    });

    await db.$transaction(async (tx) => {
      await tx.tenantSettings.upsert({
        where: { tenantId },
        create: {
          tenantId,
          workingHours: DEFAULT_WORKING_HOURS as unknown as Prisma.InputJsonValue,
          themeConfig: {},
          whatsappDefaultTemplateId: data.whatsappDefaultTemplateId,
          whatsappCustomTemplate: data.whatsappCustomTemplate,
          updatedById: actor.id,
        },
        update: {
          whatsappDefaultTemplateId: data.whatsappDefaultTemplateId,
          whatsappCustomTemplate: data.whatsappCustomTemplate,
          updatedById: actor.id,
        },
      });

      await logActivity(
        {
          tenantId,
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: "settings_updated",
          targetType: "settings",
          targetId: tenantId,
          targetLabel: "WhatsApp Şablonları",
          description: "WhatsApp hatırlatma şablonu ayarları güncellendi.",
          metadata: {
            section: "whatsapp",
            before: (before ?? {}) as Prisma.InputJsonValue,
            after: data,
          },
        },
        tx
      );
    });

    revalidatePath("/settings");
    return { ok: true };
  } catch (err) {
    console.error("[updateWhatsappSettingsAction]", err);
    return { ok: false, error: "WhatsApp ayarları kaydedilirken bir hata oluştu." };
  }
}

export async function updateCallIntegrationAction(
  input: CallIntegrationInput
): Promise<ActionResult> {
  const auth = await getAuthorizedSettingsActor();
  if (!auth.ok) return auth;
  const { user: actor, tenantId } = auth;

  const parsed = callIntegrationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Santral ayarlarını kontrol ediniz.",
    };
  }
  const data = parsed.data;

  if (data.dtmfConfirmKey === data.dtmfCancelKey) {
    return {
      ok: false,
      error: "Onay tuşu ile iptal tuşu birbirinden farklı olmalıdır.",
    };
  }

  const sub = await db.tenantSubscription.findUnique({
    where: { tenantId },
    select: { callModuleEnabled: true },
  });
  if (!sub?.callModuleEnabled) {
    return {
      ok: false,
      error: "Santral / NetGSM modülü paketinizde aktif değil. Lütfen yöneticinizle iletişime geçin.",
    };
  }

  try {
    const before = await db.tenantCallIntegration.findUnique({
      where: { tenantId },
      select: {
        isEnabled: true,
        provider: true,
        netgsmNumber: true,
        pbxBaseUrl: true,
        scheduleMode: true,
        dailyCallTime: true,
        hoursBeforeAppointment: true,
        dispatchMode: true,
        callsPerMinute: true,
        maxRetryCount: true,
        retryIntervalMinutes: true,
        dtmfConfirmKey: true,
        dtmfCancelKey: true,
      },
    });

    const newSecret = crypto.randomBytes(24).toString("hex");

    await db.$transaction(async (tx) => {
      await tx.tenantCallIntegration.upsert({
        where: { tenantId },
        create: {
          tenantId,
          isEnabled: data.isEnabled,
          provider: data.provider,
          netgsmNumber: data.netgsmNumber,
          pbxBaseUrl: data.pbxBaseUrl,
          pbxApiKey: data.pbxApiKey,
          pbxWebhookSecret: newSecret,
          scheduleMode: data.scheduleMode,
          dailyCallTime: data.dailyCallTime,
          hoursBeforeAppointment: data.hoursBeforeAppointment,
          dispatchMode: data.dispatchMode,
          callsPerMinute: data.callsPerMinute,
          maxRetryCount: data.maxRetryCount,
          retryIntervalMinutes: data.retryIntervalMinutes,
          ivrPromptScript: data.ivrPromptScript,
          dtmfConfirmKey: data.dtmfConfirmKey,
          dtmfCancelKey: data.dtmfCancelKey,
        },
        update: {
          isEnabled: data.isEnabled,
          provider: data.provider,
          netgsmNumber: data.netgsmNumber,
          pbxBaseUrl: data.pbxBaseUrl,
          ...(data.pbxApiKey !== "" ? { pbxApiKey: data.pbxApiKey } : {}),
          scheduleMode: data.scheduleMode,
          dailyCallTime: data.dailyCallTime,
          hoursBeforeAppointment: data.hoursBeforeAppointment,
          dispatchMode: data.dispatchMode,
          callsPerMinute: data.callsPerMinute,
          maxRetryCount: data.maxRetryCount,
          retryIntervalMinutes: data.retryIntervalMinutes,
          ivrPromptScript: data.ivrPromptScript,
          dtmfConfirmKey: data.dtmfConfirmKey,
          dtmfCancelKey: data.dtmfCancelKey,
        },
      });

      await logActivity(
        {
          tenantId,
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: "call_settings_updated",
          targetType: "call_integration",
          targetId: tenantId,
          targetLabel: "Santral / NetGSM",
          description: "Otomatik arama ve santral entegrasyon ayarları güncellendi.",
          metadata: {
            before: (before ?? {}) as Prisma.InputJsonValue,
            after: {
              isEnabled: data.isEnabled,
              provider: data.provider,
              netgsmNumber: data.netgsmNumber,
              pbxBaseUrl: data.pbxBaseUrl,
              scheduleMode: data.scheduleMode,
              dailyCallTime: data.dailyCallTime,
              hoursBeforeAppointment: data.hoursBeforeAppointment,
              dispatchMode: data.dispatchMode,
              callsPerMinute: data.callsPerMinute,
              maxRetryCount: data.maxRetryCount,
              retryIntervalMinutes: data.retryIntervalMinutes,
              dtmfConfirmKey: data.dtmfConfirmKey,
              dtmfCancelKey: data.dtmfCancelKey,
              apiKeyUpdated: data.pbxApiKey !== "",
            },
          },
        },
        tx
      );
    });

    revalidatePath("/settings");
    return { ok: true };
  } catch (err) {
    console.error("[updateCallIntegrationAction]", err);
    return { ok: false, error: "Santral ayarları kaydedilirken bir hata oluştu." };
  }
}

export async function regenerateCallWebhookSecretAction(): Promise<
  ActionResult<{ pbxWebhookSecret: string }>
> {
  const auth = await getAuthorizedSettingsActor();
  if (!auth.ok) return auth;
  const { user: actor, tenantId } = auth;

  const sub = await db.tenantSubscription.findUnique({
    where: { tenantId },
    select: { callModuleEnabled: true },
  });
  if (!sub?.callModuleEnabled) {
    return {
      ok: false,
      error: "Santral modülü aktif olmadığı için webhook anahtarı üretilemez.",
    };
  }

  const secret = crypto.randomBytes(24).toString("hex");

  try {
    await db.$transaction(async (tx) => {
      await tx.tenantCallIntegration.upsert({
        where: { tenantId },
        create: {
          tenantId,
          pbxWebhookSecret: secret,
        },
        update: {
          pbxWebhookSecret: secret,
        },
      });

      await logActivity(
        {
          tenantId,
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: "call_settings_updated",
          targetType: "call_integration",
          targetId: tenantId,
          targetLabel: "Webhook Anahtarı",
          description: "Santral webhook gizli anahtarı yenilendi.",
        },
        tx
      );
    });

    revalidatePath("/settings");
    return { ok: true, data: { pbxWebhookSecret: secret } };
  } catch (err) {
    console.error("[regenerateCallWebhookSecretAction]", err);
    return { ok: false, error: "Webhook anahtarı yenilenemedi." };
  }
}

export async function updateBookingSettingsAction(
  input: BookingSettingsInput
): Promise<ActionResult> {
  const auth = await getAuthorizedSettingsActor();
  if (!auth.ok) return auth;
  const { user: actor, tenantId } = auth;

  const parsed = bookingSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Online randevu ayarlarını kontrol ediniz.",
    };
  }
  const data = parsed.data;

  try {
    const before = await db.tenant.findUnique({
      where: { id: tenantId },
      select: { bookingSiteUrl: true, allowedOrigins: true },
    });

    await db.$transaction(async (tx) => {
      await tx.tenant.update({
        where: { id: tenantId },
        data: {
          bookingSiteUrl: data.bookingSiteUrl,
          allowedOrigins: data.allowedOrigins,
        },
      });

      await logActivity(
        {
          tenantId,
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: "settings_updated",
          targetType: "tenant",
          targetId: tenantId,
          targetLabel: "Online Randevu API",
          description: "Online randevu bağlantısı ve CORS izinleri güncellendi.",
          metadata: {
            section: "booking",
            before: (before ?? {}) as Prisma.InputJsonValue,
            after: data,
          },
        },
        tx
      );
    });

    revalidatePath("/settings");
    return { ok: true };
  } catch (err) {
    console.error("[updateBookingSettingsAction]", err);
    return { ok: false, error: "Online randevu ayarları kaydedilemedi." };
  }
}
