import { db } from "@/lib/db";
import { requireTenantUser } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/permissions";
import {
  DEFAULT_SCHEDULING_SETTINGS,
  normalizeWorkingHours,
} from "@/lib/scheduling/working-hours";
import { getTerminology } from "@/lib/terminology";
import { resolveThemeConfig } from "@/lib/theme";
import { SettingsClient } from "@/features/settings/components/settings-client";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireTenantUser();
  const canManageSettings = hasPermission(user, "settings_manage");
  const tenantId = user.tenantId;

  const [tenant, settings, callIntegration, subscription] = await Promise.all([
    canManageSettings
      ? db.tenant.findUnique({
          where: { id: tenantId },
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
        })
      : Promise.resolve(null),
    canManageSettings
      ? db.tenantSettings.findUnique({ where: { tenantId } })
      : Promise.resolve(null),
    canManageSettings
      ? db.tenantCallIntegration.findUnique({ where: { tenantId } })
      : Promise.resolve(null),
    db.tenantSubscription.findUnique({
      where: { tenantId },
      select: {
        callModuleEnabled: true,
        publicBookingEnabled: true,
        analyticsEnabled: true,
      },
    }),
  ]);

  return (
    <SettingsClient
      canManageSettings={canManageSettings}
      hasUserThemeOverride={Boolean(
        user.themeOverride && Object.keys(user.themeOverride).length > 0
      )}
      fallbackTenantName={user.tenant.name}
      tenant={
        tenant
          ? {
              ...tenant,
              terminology: getTerminology(
                tenant.businessType,
                tenant.terminology
              ),
            }
          : null
      }
      settings={
        canManageSettings
          ? {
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
              themeConfig: resolveThemeConfig(settings?.themeConfig),
            }
          : null
      }
      callIntegration={
        callIntegration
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
          : null
      }
      licenses={{
        callModuleEnabled: Boolean(subscription?.callModuleEnabled),
        publicBookingEnabled: subscription
          ? subscription.publicBookingEnabled
          : true,
        analyticsEnabled: subscription ? subscription.analyticsEnabled : true,
      }}
    />
  );
}
