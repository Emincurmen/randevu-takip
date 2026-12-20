import { z } from "zod";
import { DAY_KEYS, isValidTimeKey, timeToMinutes } from "@/lib/scheduling/working-hours";

export const businessTypeSchema = z.enum([
  "BEAUTY_SALON",
  "HAIR_SALON",
  "BARBER",
  "CLINIC",
  "DENTAL",
  "DIETITIAN",
  "WELLNESS",
  "CONSULTING",
  "CUSTOM",
]);

export const terminologySchema = z.object({
  businessLabel: z
    .string()
    .trim()
    .min(2, "İşletme terimi en az 2 karakter olmalıdır.")
    .max(40, "İşletme terimi en fazla 40 karakter olabilir."),
  specialistLabel: z
    .string()
    .trim()
    .min(2, "Uzman terimi en az 2 karakter olmalıdır.")
    .max(40, "Uzman terimi en fazla 40 karakter olabilir."),
  customerLabel: z
    .string()
    .trim()
    .min(2, "Müşteri terimi en az 2 karakter olmalıdır.")
    .max(40, "Müşteri terimi en fazla 40 karakter olabilir."),
  serviceLabel: z
    .string()
    .trim()
    .min(2, "Hizmet terimi en az 2 karakter olmalıdır.")
    .max(40, "Hizmet terimi en fazla 40 karakter olabilir."),
  appointmentLabel: z
    .string()
    .trim()
    .min(2, "Randevu terimi en az 2 karakter olmalıdır.")
    .max(40, "Randevu terimi en fazla 40 karakter olabilir."),
});

export const generalSettingsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "İşletme adı en az 2 karakter olmalıdır.")
    .max(100, "İşletme adı en fazla 100 karakter olabilir."),
  phone: z.string().trim().max(30, "Telefon en fazla 30 karakter olabilir.").default(""),
  email: z
    .string()
    .trim()
    .max(150, "E-posta en fazla 150 karakter olabilir.")
    .refine((val) => val === "" || z.string().email().safeParse(val).success, {
      message: "Geçerli bir e-posta adresi giriniz.",
    })
    .default(""),
  address: z.string().trim().max(300, "Adres en fazla 300 karakter olabilir.").default(""),
  timezone: z.string().trim().min(2, "Zaman dilimi seçiniz.").max(64),
  currency: z.enum(["TRY", "EUR", "USD"], {
    message: "Geçerli bir para birimi seçiniz.",
  }),
  businessType: businessTypeSchema,
  terminology: terminologySchema,
});

export type GeneralSettingsInput = z.infer<typeof generalSettingsSchema>;

const workingHoursDaySchema = z
  .object({
    open: z.string().refine(isValidTimeKey, "Geçerli bir açılış saati giriniz (SS:dd)."),
    close: z.string().refine(isValidTimeKey, "Geçerli bir kapanış saati giriniz (SS:dd)."),
    isOpen: z.boolean(),
  })
  .superRefine((entry, ctx) => {
    if (entry.isOpen && timeToMinutes(entry.open) >= timeToMinutes(entry.close)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Açılış saati kapanış saatinden önce olmalıdır.",
        path: ["close"],
      });
    }
  });

export const workingHoursSchema = z.object({
  mon: workingHoursDaySchema,
  tue: workingHoursDaySchema,
  wed: workingHoursDaySchema,
  thu: workingHoursDaySchema,
  fri: workingHoursDaySchema,
  sat: workingHoursDaySchema,
  sun: workingHoursDaySchema,
});

export const hoursEngineSettingsSchema = z.object({
  workingHours: workingHoursSchema,
  serviceRecoveryMinutes: z.number().int().min(0, "Negatif olamaz.").max(180, "En fazla 180 dk olabilir."),
  schedulingSlotMinutes: z.number().int().min(5, "En az 5 dk olmalıdır.").max(120, "En fazla 120 dk olabilir."),
  crossStaffTransitionMinutes: z.number().int().min(0, "Negatif olamaz.").max(120, "En fazla 120 dk olabilir."),
  autoCompleteEnabled: z.boolean(),
  autoCompleteGraceMinutes: z.number().int().min(0, "Negatif olamaz.").max(720, "En fazla 720 dk (12 saat) olabilir."),
});

export type HoursEngineSettingsInput = z.infer<typeof hoursEngineSettingsSchema>;

export const themeConfigSchema = z.object({
  palette: z.enum(["ocean", "indigo", "rose", "emerald", "amber", "slate"]),
  mode: z.enum(["light", "dark", "system"]),
  fontFamily: z.enum(["jakarta", "poppins", "inter", "fira"]),
  fontScale: z.enum(["sm", "md", "lg"]),
  radius: z.enum(["sharp", "balanced", "soft"]),
});

export type ThemeConfigInput = z.infer<typeof themeConfigSchema>;

export const whatsappSettingsSchema = z.object({
  whatsappDefaultTemplateId: z.string().trim().min(1).max(64),
  whatsappCustomTemplate: z.string().max(1500, "Şablon en fazla 1500 karakter olabilir.").default(""),
});

export type WhatsappSettingsInput = z.infer<typeof whatsappSettingsSchema>;

export const callIntegrationSchema = z.object({
  isEnabled: z.boolean(),
  provider: z.enum(["NETGSM_SANTRAL", "CUSTOM_SIP", "MOCK"]),
  netgsmNumber: z.string().trim().max(32).default(""),
  pbxBaseUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (val) => {
        if (!val) return true;
        try {
          const u = new URL(val);
          return u.protocol === "https:" || u.protocol === "http:";
        } catch {
          return false;
        }
      },
      { message: "Geçerli bir API adresi giriniz (https://...)." }
    )
    .default(""),
  pbxApiKey: z.string().trim().max(300).default(""),
  scheduleMode: z.enum(["FIXED_DAILY_TIME", "HOURS_BEFORE_APPOINTMENT"]),
  dailyCallTime: z.string().refine(isValidTimeKey, "Geçerli bir saat giriniz (SS:dd)."),
  hoursBeforeAppointment: z.number().int().min(1, "En az 1 saat olmalıdır.").max(72, "En fazla 72 saat olabilir."),
  dispatchMode: z.enum(["BATCH_ALL", "PACED_PER_MINUTE"]),
  callsPerMinute: z.number().int().min(1, "En az 1 arama/dk olmalıdır.").max(60, "En fazla 60 arama/dk olabilir."),
  maxRetryCount: z.number().int().min(0, "Negatif olamaz.").max(10, "En fazla 10 deneme olabilir."),
  retryIntervalMinutes: z.number().int().min(1, "En az 1 dk olmalıdır.").max(240, "En fazla 240 dk olabilir."),
  ivrPromptScript: z.string().max(2000, "IVR metni en fazla 2000 karakter olabilir.").default(""),
  dtmfConfirmKey: z.string().trim().regex(/^[0-9*#]$/, "Tek tuş giriniz (0-9, *, #)."),
  dtmfCancelKey: z.string().trim().regex(/^[0-9*#]$/, "Tek tuş giriniz (0-9, *, #)."),
});

export type CallIntegrationInput = z.infer<typeof callIntegrationSchema>;

export const bookingSettingsSchema = z.object({
  bookingSiteUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (val) => {
        if (!val) return true;
        try {
          const u = new URL(val);
          return u.protocol === "https:" || u.protocol === "http:";
        } catch {
          return false;
        }
      },
      { message: "Geçerli bir web sitesi adresi giriniz (https://...)." }
    )
    .default(""),
  allowedOrigins: z.string().trim().max(1000).default(""),
});

export type BookingSettingsInput = z.infer<typeof bookingSettingsSchema>;

export const TIMEZONE_OPTIONS = [
  { value: "Europe/Istanbul", label: "İstanbul (GMT+3)" },
  { value: "Europe/London", label: "Londra (GMT+0/+1)" },
  { value: "Europe/Berlin", label: "Berlin (GMT+1/+2)" },
  { value: "Europe/Paris", label: "Paris (GMT+1/+2)" },
  { value: "Europe/Amsterdam", label: "Amsterdam (GMT+1/+2)" },
  { value: "Asia/Dubai", label: "Dubai (GMT+4)" },
  { value: "Asia/Baku", label: "Bakü (GMT+4)" },
  { value: "America/New_York", label: "New York (GMT-5/-4)" },
] as const;

export const CURRENCY_OPTIONS = [
  { value: "TRY", label: "TRY (₺) — Türk Lirası" },
  { value: "EUR", label: "EUR (€) — Euro" },
  { value: "USD", label: "USD ($) — ABD Doları" },
] as const;

export { DAY_KEYS };
