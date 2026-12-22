import type { BusinessType } from "@prisma/client";
import type { TenantTerminology } from "@/lib/terminology";
import type { WorkingHours } from "@/lib/scheduling/working-hours";
import type { ThemeConfig } from "@/lib/theme";

export interface SettingsTenantData {
  id: string;
  name: string;
  slug: string;
  businessType: BusinessType;
  terminology: TenantTerminology;
  phone: string;
  email: string;
  address: string;
  timezone: string;
  currency: string;
  bookingSiteUrl: string;
  allowedOrigins: string;
}

export interface SettingsEngineData {
  workingHours: WorkingHours;
  serviceRecoveryMinutes: number;
  schedulingSlotMinutes: number;
  crossStaffTransitionMinutes: number;
  autoCompleteEnabled: boolean;
  autoCompleteGraceMinutes: number;
  whatsappDefaultTemplateId: string;
  whatsappCustomTemplate: string;
  themeConfig: ThemeConfig;
}

export interface SettingsLicenses {
  callModuleEnabled: boolean;
  publicBookingEnabled: boolean;
  analyticsEnabled: boolean;
}
