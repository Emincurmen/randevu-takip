import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions";
import {
  DEFAULT_SCHEDULING_SETTINGS,
  normalizeWorkingHours,
} from "@/lib/scheduling/working-hours";
import { getTerminology } from "@/lib/terminology";
import { resolveThemeConfig } from "@/lib/theme";

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return NextResponse.json(
      { ok: false, error: "Oturum açmanız gerekiyor." },
      { status: 401 }
    );
  }

  const canManageSettings = hasPermission(user, "settings_manage");

  try {
    const [tenant, settings, callIntegration, subscription] = await Promise.all([
      db.tenant.findUnique({
        where: { id: user.tenantId },
        select: {
          id: true,
          name: true,
          slug: true,
          businessType: true,
          terminology: true,
          phone: true,
          email: true,
          address: true,
          timezone: true,
          currency: true,
          bookingSiteUrl: true,
          allowedOrigins: true,
        },
      }),
      db.tenantSettings.findUnique({
        where: { tenantId: user.tenantId },
      }),
      canManageSettings
        ? db.tenantCallIntegration.findUnique({
            where: { tenantId: user.tenantId },
          })
        : Promise.resolve(null),
      db.tenantSubscription.findUnique({
        where: { tenantId: user.tenantId },
        select: {
          callModuleEnabled: true,
          publicBookingEnabled: true,
          analyticsEnabled: true,
        },
      }),
    ]);

    if (!tenant) {
      return NextResponse.json(
        { ok: false, error: "İşletme bulunamadı." },
        { status: 404 }
      );
    }

    const themeConfig = resolveThemeConfig(settings?.themeConfig);

    if (!canManageSettings) {
      return NextResponse.json({
        ok: true,
        canManageSettings: false,
        themeConfig,
        userThemeOverride: user.themeOverride,
      });
    }

    return NextResponse.json({
      ok: true,
      canManageSettings: true,
      tenant: {
        ...tenant,
        terminology: getTerminology(tenant.businessType, tenant.terminology),
      },
      settings: {
        workingHours: normalizeWorkingHours(settings?.workingHours),
        serviceRecoveryMinutes:
          settings?.serviceRecoveryMinutes ??
          DEFAULT_SCHEDULING_SETTINGS.serviceRecoveryMinutes,
        schedulingSlotMinutes:
          settings?.schedulingSlotMinutes ??
          DEFAULT_SCHEDULING_SETTINGS.schedulingSlotMinutes,
        crossStaffTransitionMinutes:
          settings?.crossStaffTransitionMinutes ??
          DEFAULT_SCHEDULING_SETTINGS.crossStaffTransitionMinutes,
        autoCompleteEnabled: settings ? settings.autoCompleteEnabled : true,
        autoCompleteGraceMinutes: settings?.autoCompleteGraceMinutes ?? 0,
        whatsappDefaultTemplateId:
          settings?.whatsappDefaultTemplateId ?? "polite_confirmation",
        whatsappCustomTemplate: settings?.whatsappCustomTemplate ?? "",
        themeConfig,
      },
      userThemeOverride: user.themeOverride,
      callIntegration: callIntegration
        ? {
            isEnabled: callIntegration.isEnabled,
            provider: callIntegration.provider,
            netgsmNumber: callIntegration.netgsmNumber,
            pbxBaseUrl: callIntegration.pbxBaseUrl,
            hasApiKey: Boolean(callIntegration.pbxApiKey),
            pbxWebhookSecret: callIntegration.pbxWebhookSecret,
            scheduleMode: callIntegration.scheduleMode,
            dailyCallTime: callIntegration.dailyCallTime,
            hoursBeforeAppointment: callIntegration.hoursBeforeAppointment,
            dispatchMode: callIntegration.dispatchMode,
            callsPerMinute: callIntegration.callsPerMinute,
            maxRetryCount: callIntegration.maxRetryCount,
            retryIntervalMinutes: callIntegration.retryIntervalMinutes,
            ivrPromptScript: callIntegration.ivrPromptScript,
            dtmfConfirmKey: callIntegration.dtmfConfirmKey,
            dtmfCancelKey: callIntegration.dtmfCancelKey,
          }
        : null,
      licenses: {
        callModuleEnabled: Boolean(subscription?.callModuleEnabled),
        publicBookingEnabled: subscription
          ? subscription.publicBookingEnabled
          : true,
        analyticsEnabled: subscription ? subscription.analyticsEnabled : true,
      },
    });
  } catch (err) {
    console.error("[GET /api/settings]", err);
    return NextResponse.json(
      { ok: false, error: "Ayarlar yüklenemedi." },
      { status: 500 }
    );
  }
}
