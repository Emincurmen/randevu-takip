import type { BusinessType } from "@prisma/client";

export interface TenantTerminology {
  businessLabel: string;
  specialistLabel: string;
  customerLabel: string;
  serviceLabel: string;
  appointmentLabel: string;
}

export const BUSINESS_TYPE_LABELS_TR: Record<BusinessType, string> = {
  BEAUTY_SALON: "Güzellik Salonu",
  HAIR_SALON: "Kuaför",
  BARBER: "Berber",
  CLINIC: "Klinik",
  DENTAL: "Diş Kliniği",
  DIETITIAN: "Diyetisyen",
  WELLNESS: "Spa & Wellness",
  CONSULTING: "Danışmanlık",
  CUSTOM: "Özel İşletme",
};

export const BUSINESS_TYPE_PRESETS: Record<BusinessType, TenantTerminology> = {
  BEAUTY_SALON: {
    businessLabel: "Güzellik Salonu",
    specialistLabel: "Uzman",
    customerLabel: "Müşteri",
    serviceLabel: "Hizmet",
    appointmentLabel: "Randevu",
  },
  HAIR_SALON: {
    businessLabel: "Kuaför Salonu",
    specialistLabel: "Stilist",
    customerLabel: "Müşteri",
    serviceLabel: "İşlem",
    appointmentLabel: "Randevu",
  },
  BARBER: {
    businessLabel: "Berber Salonu",
    specialistLabel: "Berber",
    customerLabel: "Müşteri",
    serviceLabel: "Hizmet",
    appointmentLabel: "Randevu",
  },
  CLINIC: {
    businessLabel: "Klinik",
    specialistLabel: "Doktor",
    customerLabel: "Hasta",
    serviceLabel: "Muayene",
    appointmentLabel: "Randevu",
  },
  DENTAL: {
    businessLabel: "Diş Kliniği",
    specialistLabel: "Diş Hekimi",
    customerLabel: "Hasta",
    serviceLabel: "Tedavi",
    appointmentLabel: "Randevu",
  },
  DIETITIAN: {
    businessLabel: "Diyetisyen Kliniği",
    specialistLabel: "Diyetisyen",
    customerLabel: "Danışan",
    serviceLabel: "Seans",
    appointmentLabel: "Randevu",
  },
  WELLNESS: {
    businessLabel: "Wellness Merkezi",
    specialistLabel: "Terapist",
    customerLabel: "Misafir",
    serviceLabel: "Terapi",
    appointmentLabel: "Rezervasyon",
  },
  CONSULTING: {
    businessLabel: "Danışmanlık Ofisi",
    specialistLabel: "Danışman",
    customerLabel: "Danışan",
    serviceLabel: "Görüşme",
    appointmentLabel: "Randevu",
  },
  CUSTOM: {
    businessLabel: "İşletme",
    specialistLabel: "Personel",
    customerLabel: "Müşteri",
    serviceLabel: "Hizmet",
    appointmentLabel: "Randevu",
  },
};

export function getTerminology(
  businessType: BusinessType,
  custom?: unknown
): TenantTerminology {
  const preset = BUSINESS_TYPE_PRESETS[businessType] ?? BUSINESS_TYPE_PRESETS.CUSTOM;
  if (!custom || typeof custom !== "object" || Array.isArray(custom)) {
    return { ...preset };
  }
  const c = custom as Partial<Record<keyof TenantTerminology, unknown>>;
  const pick = (key: keyof TenantTerminology) =>
    typeof c[key] === "string" && c[key]!.trim().length > 0
      ? c[key]!.trim()
      : preset[key];
  return {
    businessLabel: pick("businessLabel"),
    specialistLabel: pick("specialistLabel"),
    customerLabel: pick("customerLabel"),
    serviceLabel: pick("serviceLabel"),
    appointmentLabel: pick("appointmentLabel"),
  };
}

/**
 * Simple Turkish plural helper for common terminology words.
 */
export function pluralizeTr(word: string): string {
  const trimmed = word.trim();
  if (!trimmed) return "";
  const lower = trimmed.toLocaleLowerCase("tr-TR");
  const backVowels = /[aıou][^aeıioöuü]*$/;
  if (lower.endsWith("lar") || lower.endsWith("ler")) return trimmed;
  return `${trimmed}${backVowels.test(lower) ? "lar" : "ler"}`;
}
