import { z } from "zod";
import { isValidPhone, normalizePhone } from "@/lib/phone";
import type {
  CommunicationPreference,
  CustomerNoteType,
  Gender,
  PreferredTimeOfDay,
  PriceSensitivity,
} from "@prisma/client";

export const POSITIVE_TRAIT_PRESETS = [
  "Dakik",
  "Sohbeti Sever",
  "Sessiz Tercih Eder",
  "Sadık",
  "Tavsiye Eder",
  "Düzenli",
  "Esnek Saatli",
  "VIP İlgisi",
  "Kampanya Sever",
  "Detaycı",
] as const;

export const NEGATIVE_TRAIT_PRESETS = [
  "Sık Geç Kalır",
  "Son Dakika İptali",
  "Hassas Cilt/Alerji",
  "Fiyat Hassasiyeti",
  "Sabırsız",
  "Yoğun Program",
  "Özel Beklenti",
] as const;

export const GENDER_LABELS_TR: Record<Gender, string> = {
  FEMALE: "Kadın",
  MALE: "Erkek",
  UNSPECIFIED: "Belirtilmedi",
};

export const COMMUNICATION_PREF_LABELS_TR: Record<CommunicationPreference, string> = {
  WHATSAPP: "WhatsApp",
  PHONE: "Telefon",
  SMS: "SMS",
  ANY: "Farksız",
};

export const PREFERRED_TIME_LABELS_TR: Record<PreferredTimeOfDay, string> = {
  MORNING: "Sabah",
  AFTERNOON: "Öğle",
  EVENING: "Akşam",
  ANY: "Farksız",
};

export const PRICE_SENSITIVITY_LABELS_TR: Record<PriceSensitivity, string> = {
  LOW: "Düşük",
  MEDIUM: "Orta",
  HIGH: "Yüksek",
  UNKNOWN: "Bilinmiyor",
};

export const NOTE_TYPE_LABELS_TR: Record<CustomerNoteType, string> = {
  GENERAL: "Genel",
  PREFERENCE: "Tercih",
  WARNING: "Uyarı",
  FOLLOW_UP: "Takip",
};

function sanitizeStringArray(arr: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of arr) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLocaleLowerCase("tr-TR");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed.slice(0, 40));
    if (out.length >= 25) break;
  }
  return out;
}

export const createCustomerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Ad soyad en az 2 karakter olmalıdır.")
    .max(120, "Ad soyad en fazla 120 karakter olabilir."),
  phone: z
    .string()
    .trim()
    .min(1, "Telefon numarası zorunludur.")
    .refine((v) => isValidPhone(v), {
      message: "Geçerli bir telefon numarası girin (ör. 0532 123 45 67).",
    }),
  email: z
    .string()
    .trim()
    .max(150, "E-posta en fazla 150 karakter olabilir.")
    .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
      message: "Geçerli bir e-posta adresi girin.",
    })
    .optional()
    .default(""),
  birthDate: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), {
      message: "Geçerli bir doğum tarihi seçin.",
    })
    .optional()
    .default(""),
  gender: z.enum(["FEMALE", "MALE", "UNSPECIFIED"]).optional().default("UNSPECIFIED"),
  tags: z
    .array(z.string().trim().max(40))
    .optional()
    .default([])
    .transform(sanitizeStringArray),
});

export type CreateCustomerInput = z.input<typeof createCustomerSchema>;
export type CreateCustomerParsed = z.output<typeof createCustomerSchema>;

export const updateCustomerSchema = createCustomerSchema;
export type UpdateCustomerInput = CreateCustomerInput;

export const updateCustomerAiProfileSchema = z.object({
  positiveTraits: z
    .array(z.string().trim().max(40))
    .default([])
    .transform(sanitizeStringArray),
  negativeTraits: z
    .array(z.string().trim().max(40))
    .default([])
    .transform(sanitizeStringArray),
  communicationPreference: z.enum(["WHATSAPP", "PHONE", "SMS", "ANY"]),
  preferredTimeOfDay: z.enum(["MORNING", "AFTERNOON", "EVENING", "ANY"]),
  priceSensitivity: z.enum(["LOW", "MEDIUM", "HIGH", "UNKNOWN"]),
  allergiesOrSensitivities: z.string().trim().max(1000).default(""),
  goodTraitsNote: z.string().trim().max(1000).default(""),
  badTraitsNote: z.string().trim().max(1000).default(""),
  tags: z
    .array(z.string().trim().max(40))
    .default([])
    .transform(sanitizeStringArray),
});

export type UpdateCustomerAiProfileInput = z.input<typeof updateCustomerAiProfileSchema>;

export const addCustomerNoteSchema = z.object({
  type: z.enum(["GENERAL", "PREFERENCE", "WARNING", "FOLLOW_UP"]).default("GENERAL"),
  text: z
    .string()
    .trim()
    .min(2, "Not metni en az 2 karakter olmalıdır.")
    .max(2000, "Not metni en fazla 2000 karakter olabilir."),
  isPinned: z.boolean().optional().default(false),
});

export type AddCustomerNoteInput = z.input<typeof addCustomerNoteSchema>;

export interface AiProfileScoreInput {
  email?: string | null;
  birthDate?: string | Date | null;
  gender?: Gender | string | null;
  tags?: string[] | null;
  positiveTraits?: string[] | null;
  negativeTraits?: string[] | null;
  communicationPreference?: CommunicationPreference | string | null;
  preferredTimeOfDay?: PreferredTimeOfDay | string | null;
  priceSensitivity?: PriceSensitivity | string | null;
  allergiesOrSensitivities?: string | null;
  goodTraitsNote?: string | null;
  badTraitsNote?: string | null;
  visitCount?: number | null;
  notesCount?: number | null;
}

export interface AiProfileScoreResult {
  score: number;
  completedChecks: string[];
  missingChecks: string[];
}

/**
 * Computes deterministic 0-100 AI profile readiness score for a customer.
 */
export function computeAiProfileScore(input: AiProfileScoreInput): AiProfileScoreResult {
  const checks: { label: string; weight: number; done: boolean }[] = [
    {
      label: "Olumlu karakter özellikleri",
      weight: 20,
      done: (input.positiveTraits?.length ?? 0) > 0,
    },
    {
      label: "Dikkat edilecek noktalar veya not",
      weight: 10,
      done:
        (input.negativeTraits?.length ?? 0) > 0 ||
        Boolean(input.badTraitsNote?.trim()),
    },
    {
      label: "İyi huy / gözlem notu",
      weight: 10,
      done: Boolean(input.goodTraitsNote?.trim()),
    },
    {
      label: "Tercih edilen zaman dilimi",
      weight: 10,
      done: Boolean(input.preferredTimeOfDay && input.preferredTimeOfDay !== "ANY"),
    },
    {
      label: "Fiyat hassasiyeti",
      weight: 10,
      done: Boolean(input.priceSensitivity && input.priceSensitivity !== "UNKNOWN"),
    },
    {
      label: "Alerji / hassasiyet bilgisi",
      weight: 10,
      done: Boolean(input.allergiesOrSensitivities?.trim()),
    },
    {
      label: "Özel etiketler",
      weight: 10,
      done: (input.tags?.length ?? 0) > 0,
    },
    {
      label: "Doğum tarihi veya e-posta",
      weight: 10,
      done: Boolean(input.birthDate) || Boolean(input.email?.trim()),
    },
    {
      label: "Ziyaret veya serbest not geçmişi",
      weight: 10,
      done: (input.visitCount ?? 0) > 0 || (input.notesCount ?? 0) > 0,
    },
  ];

  let score = 0;
  const completedChecks: string[] = [];
  const missingChecks: string[] = [];

  for (const c of checks) {
    if (c.done) {
      score += c.weight;
      completedChecks.push(c.label);
    } else {
      missingChecks.push(c.label);
    }
  }

  return {
    score: Math.min(100, Math.max(0, score)),
    completedChecks,
    missingChecks,
  };
}

export function buildDeterministicAiSummary(params: {
  communicationPreference: CommunicationPreference;
  preferredTimeOfDay: PreferredTimeOfDay;
  priceSensitivity: PriceSensitivity;
  positiveTraits: string[];
  negativeTraits: string[];
  allergiesOrSensitivities: string;
  avgDaysBetweenVisits: number | null;
  daysSinceLastVisit: number | null;
  topServiceNames?: string[];
}): string {
  const parts: string[] = [];

  if (params.avgDaysBetweenVisits && params.avgDaysBetweenVisits > 0) {
    const avg = Math.round(params.avgDaysBetweenVisits);
    if (
      params.daysSinceLastVisit !== null &&
      params.daysSinceLastVisit > params.avgDaysBetweenVisits * 1.5
    ) {
      parts.push(
        `Ortalama ${avg} günde bir ziyaret ediyor; son ziyaret ${params.daysSinceLastVisit} gün önce olduğu için geri kazanma iletişimi önerilir.`
      );
    } else if (params.daysSinceLastVisit !== null) {
      parts.push(
        `Ortalama ${avg} günde bir geliyor (son ziyaret ${params.daysSinceLastVisit} gün önce).`
      );
    } else {
      parts.push(`Ortalama ziyaret aralığı ${avg} gün.`);
    }
  } else if (params.daysSinceLastVisit !== null) {
    parts.push(`Son ziyaret ${params.daysSinceLastVisit} gün önce gerçekleşti.`);
  }

  if (params.topServiceNames && params.topServiceNames.length > 0) {
    parts.push(`Öne çıkan hizmetler: ${params.topServiceNames.slice(0, 3).join(", ")}.`);
  }

  const comm = COMMUNICATION_PREF_LABELS_TR[params.communicationPreference];
  const time = PREFERRED_TIME_LABELS_TR[params.preferredTimeOfDay];
  if (params.preferredTimeOfDay !== "ANY") {
    parts.push(`İletişimde ${comm}, randevuda ${time.toLocaleLowerCase("tr-TR")} saatleri tercih ediliyor.`);
  } else {
    parts.push(`Tercih edilen iletişim kanalı: ${comm}.`);
  }

  if (params.priceSensitivity === "HIGH") {
    parts.push("Fiyat hassasiyeti yüksek — paket veya kampanya bilgisi öne çıkarılabilir.");
  } else if (params.priceSensitivity === "LOW") {
    parts.push("Fiyat hassasiyeti düşük — kalite ve konfor vurgusu daha etkilidir.");
  }

  if (params.positiveTraits.length > 0) {
    parts.push(`Güçlü yönler: ${params.positiveTraits.slice(0, 4).join(", ")}.`);
  }

  if (params.negativeTraits.length > 0) {
    parts.push(`Dikkat: ${params.negativeTraits.slice(0, 3).join(", ")}.`);
  }

  if (params.allergiesOrSensitivities.trim()) {
    parts.push(`Hassasiyet/Alerji uyarısı: ${params.allergiesOrSensitivities.trim()}.`);
  }

  return parts.join(" ").slice(0, 1200);
}

export function normalizeCustomerPhoneForCheck(raw: string): string {
  return normalizePhone(raw);
}
