import { z } from "zod";
import type {
  BillingCycle,
  BusinessType,
  InvoiceStatus,
  SubscriptionStatus,
} from "@prisma/client";

export const BUSINESS_TYPE_VALUES: [BusinessType, ...BusinessType[]] = [
  "BEAUTY_SALON",
  "HAIR_SALON",
  "BARBER",
  "CLINIC",
  "DENTAL",
  "DIETITIAN",
  "WELLNESS",
  "CONSULTING",
  "CUSTOM",
];

export const BILLING_CYCLE_VALUES: [BillingCycle, ...BillingCycle[]] = [
  "MONTHLY",
  "YEARLY",
];

export const SUBSCRIPTION_STATUS_VALUES: [
  SubscriptionStatus,
  ...SubscriptionStatus[],
] = ["TRIAL", "ACTIVE", "PAST_DUE", "SUSPENDED", "CANCELLED", "EXPIRED"];

export const INVOICE_STATUS_VALUES: [InvoiceStatus, ...InvoiceStatus[]] = [
  "PAID",
  "PENDING",
  "OVERDUE",
  "REFUNDED",
];

export const SUBSCRIPTION_STATUS_LABELS_TR: Record<SubscriptionStatus, string> = {
  TRIAL: "Deneme",
  ACTIVE: "Aktif",
  PAST_DUE: "Ödeme Gecikmiş",
  SUSPENDED: "Askıda",
  CANCELLED: "İptal Edildi",
  EXPIRED: "Süresi Doldu",
};

export const INVOICE_STATUS_LABELS_TR: Record<InvoiceStatus, string> = {
  PAID: "Ödendi",
  PENDING: "Bekliyor",
  OVERDUE: "Gecikmiş",
  REFUNDED: "İade Edildi",
};

export const BILLING_CYCLE_LABELS_TR: Record<BillingCycle, string> = {
  MONTHLY: "Aylık",
  YEARLY: "Yıllık",
};

export const TIMEZONE_OPTIONS = [
  { value: "Europe/Istanbul", label: "İstanbul (UTC+3)" },
  { value: "Europe/London", label: "Londra (UTC+0/+1)" },
  { value: "Europe/Berlin", label: "Berlin (UTC+1/+2)" },
  { value: "Asia/Dubai", label: "Dubai (UTC+4)" },
  { value: "UTC", label: "UTC" },
] as const;

export const CURRENCY_OPTIONS = [
  { value: "TRY", label: "TRY (₺)" },
  { value: "USD", label: "USD ($)" },
  { value: "EUR", label: "EUR (€)" },
  { value: "GBP", label: "GBP (£)" },
] as const;

export const INVOICE_PAYMENT_METHODS = [
  { value: "Havale / EFT", label: "Havale / EFT" },
  { value: "Kredi Kartı", label: "Kredi Kartı" },
  { value: "Nakit", label: "Nakit" },
  { value: "Sanal POS", label: "Sanal POS" },
  { value: "Diğer", label: "Diğer" },
] as const;

export const createTenantSchema = z.object({
  // Step 1: Business Info
  name: z
    .string()
    .trim()
    .min(2, "İşletme adı en az 2 karakter olmalıdır.")
    .max(120, "İşletme adı en fazla 120 karakter olabilir."),
  slug: z
    .string()
    .trim()
    .min(2, "Slug en az 2 karakter olmalıdır.")
    .max(60, "Slug en fazla 60 karakter olabilir.")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug yalnızca küçük harf, rakam ve tire içerebilir."
    ),
  businessType: z.enum(BUSINESS_TYPE_VALUES),
  phone: z.string().trim().max(40).default(""),
  email: z
    .string()
    .trim()
    .email("Geçerli bir işletme e-posta adresi girin.")
    .or(z.literal(""))
    .default(""),
  address: z.string().trim().max(300).default(""),
  timezone: z.string().trim().min(1).max(60).default("Europe/Istanbul"),
  currency: z.string().trim().min(3).max(5).default("TRY"),

  // Step 2: Subscription
  planId: z.string().trim().min(1, "Lütfen bir abonelik planı seçin."),
  billingCycle: z.enum(BILLING_CYCLE_VALUES),
  subscriptionStatus: z.enum(["ACTIVE", "TRIAL"]),
  startsAt: z.string().trim().min(1, "Başlangıç tarihi zorunludur."),
  endsAt: z.string().trim().min(1, "Bitiş tarihi zorunludur."),
  priceAmount: z.coerce
    .number()
    .int("Tutar tam sayı olmalıdır.")
    .min(0, "Tutar 0 veya daha büyük olmalıdır.")
    .max(10_000_000),
  autoRenew: z.boolean().default(true),
  callModuleEnabled: z.boolean().default(false),
  publicBookingEnabled: z.boolean().default(true),
  analyticsEnabled: z.boolean().default(true),
  subscriptionNotes: z.string().trim().max(500).default(""),
  initialInvoiceMode: z.enum(["NONE", "PAID", "PENDING"]).default("NONE"),
  initialInvoicePaymentMethod: z.string().trim().max(60).default("Havale / EFT"),

  // Step 3: Initial Tenant Admin
  adminFullName: z
    .string()
    .trim()
    .min(2, "Yönetici adı soyadı en az 2 karakter olmalıdır.")
    .max(100),
  adminEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Geçerli bir yönetici e-posta adresi girin."),
  adminPhone: z.string().trim().max(40).default(""),
  adminPassword: z
    .string()
    .min(8, "Şifre en az 8 karakter olmalıdır.")
    .max(128, "Şifre en fazla 128 karakter olabilir."),
});

export type CreateTenantInput = z.infer<typeof createTenantSchema>;

export const updateTenantInfoSchema = z.object({
  name: z.string().trim().min(2, "İşletme adı en az 2 karakter olmalıdır.").max(120),
  slug: z
    .string()
    .trim()
    .min(2, "Slug en az 2 karakter olmalıdır.")
    .max(60)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug yalnızca küçük harf, rakam ve tire içerebilir."
    ),
  businessType: z.enum(BUSINESS_TYPE_VALUES),
  phone: z.string().trim().max(40).default(""),
  email: z
    .string()
    .trim()
    .email("Geçerli bir e-posta adresi girin.")
    .or(z.literal(""))
    .default(""),
  address: z.string().trim().max(300).default(""),
  timezone: z.string().trim().min(1).max(60).default("Europe/Istanbul"),
  currency: z.string().trim().min(3).max(5).default("TRY"),
  bookingSiteUrl: z.string().trim().max(300).default(""),
  allowedOrigins: z.string().trim().max(1000).default(""),
});

export type UpdateTenantInfoInput = z.infer<typeof updateTenantInfoSchema>;

export const updateSubscriptionSchema = z.object({
  planId: z.string().trim().min(1, "Plan seçimi zorunludur."),
  billingCycle: z.enum(BILLING_CYCLE_VALUES),
  status: z.enum(SUBSCRIPTION_STATUS_VALUES),
  startsAt: z.string().trim().min(1, "Başlangıç tarihi zorunludur."),
  endsAt: z.string().trim().min(1, "Bitiş tarihi zorunludur."),
  priceAmount: z.coerce
    .number()
    .int("Tutar tam sayı olmalıdır.")
    .min(0, "Tutar 0 veya daha büyük olmalıdır.")
    .max(10_000_000),
  autoRenew: z.boolean(),
  callModuleEnabled: z.boolean(),
  publicBookingEnabled: z.boolean(),
  analyticsEnabled: z.boolean(),
  notes: z.string().trim().max(1000).default(""),
});

export type UpdateSubscriptionInput = z.infer<typeof updateSubscriptionSchema>;

export const updateTenantModulesSchema = z.object({
  callModuleEnabled: z.boolean(),
  publicBookingEnabled: z.boolean(),
  analyticsEnabled: z.boolean(),
});

export type UpdateTenantModulesInput = z.infer<typeof updateTenantModulesSchema>;

export const resetTenantUserPasswordSchema = z.object({
  newPassword: z
    .string()
    .min(8, "Yeni şifre en az 8 karakter olmalıdır.")
    .max(128, "Yeni şifre en fazla 128 karakter olabilir."),
});

export const createInvoiceSchema = z.object({
  tenantId: z.string().trim().min(1, "İşletme seçimi zorunludur."),
  amount: z.coerce
    .number()
    .int("Tutar tam sayı olmalıdır.")
    .min(1, "Tutar en az 1 olmalıdır.")
    .max(10_000_000),
  billingCycle: z.enum(BILLING_CYCLE_VALUES),
  planName: z.string().trim().min(1, "Plan adı zorunludur.").max(120),
  currency: z.string().trim().min(3).max(5).default("TRY"),
  periodStart: z.string().trim().min(1, "Dönem başlangıcı zorunludur."),
  periodEnd: z.string().trim().min(1, "Dönem bitişi zorunludur."),
  status: z.enum(INVOICE_STATUS_VALUES),
  paymentMethod: z.string().trim().max(60).default(""),
  notes: z.string().trim().max(500).default(""),
});

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;

export const updateInvoiceStatusSchema = z.object({
  status: z.enum(INVOICE_STATUS_VALUES),
  paymentMethod: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const planSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Plan kodu en az 2 karakter olmalıdır.")
    .max(40, "Plan kodu en fazla 40 karakter olabilir.")
    .regex(
      /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/,
      "Plan kodu yalnızca küçük harf, rakam, tire veya alt çizgi içerebilir."
    ),
  name: z
    .string()
    .trim()
    .min(2, "Plan adı en az 2 karakter olmalıdır.")
    .max(80, "Plan adı en fazla 80 karakter olabilir."),
  description: z.string().trim().max(400).default(""),
  monthlyPrice: z.coerce
    .number()
    .int("Aylık fiyat tam sayı olmalıdır.")
    .min(0, "Aylık fiyat negatif olamaz.")
    .max(1_000_000),
  yearlyPrice: z.coerce
    .number()
    .int("Yıllık fiyat tam sayı olmalıdır.")
    .min(0, "Yıllık fiyat negatif olamaz.")
    .max(10_000_000),
  maxStaff: z.coerce
    .number()
    .int("Personel limiti tam sayı olmalıdır.")
    .min(1, "Personel limiti en az 1 olmalıdır.")
    .max(10000),
  maxMonthlyAppointments: z
    .union([
      z.coerce.number().int("Randevu limiti tam sayı olmalıdır.").min(1).max(1_000_000),
      z.null(),
      z.literal(""),
    ])
    .transform((val) => (val === "" || val === null ? null : val)),
  includesCallModule: z.boolean().default(false),
  includesPublicBooking: z.boolean().default(true),
  includesAnalytics: z.boolean().default(true),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export type PlanInput = z.infer<typeof planSchema>;

/**
 * Computes yearly discount percentage compared to 12x monthly price.
 */
export function calculateYearlySavingsPercent(
  monthlyPrice: number,
  yearlyPrice: number
): number {
  const fullYear = monthlyPrice * 12;
  if (fullYear <= 0 || yearlyPrice >= fullYear) return 0;
  return Math.round(((fullYear - yearlyPrice) / fullYear) * 100);
}

/**
 * Computes MRR contribution for a single subscription.
 */
export function calculateMrrContribution(
  priceAmount: number,
  billingCycle: BillingCycle
): number {
  if (!Number.isFinite(priceAmount) || priceAmount <= 0) return 0;
  return billingCycle === "YEARLY" ? priceAmount / 12 : priceAmount;
}

/**
 * Adds 1 month or 1 year to a YYYY-MM-DD string and returns YYYY-MM-DD.
 */
export function computePeriodEndDateKey(
  startDateKey: string,
  billingCycle: BillingCycle
): string {
  const base = startDateKey.length === 10 ? new Date(`${startDateKey}T00:00:00Z`) : new Date(startDateKey);
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + (billingCycle === "YEARLY" ? 365 : 30));
    return fallback.toISOString().slice(0, 10);
  }
  const end = new Date(base.getTime());
  if (billingCycle === "YEARLY") {
    end.setUTCFullYear(end.getUTCFullYear() + 1);
  } else {
    end.setUTCMonth(end.getUTCMonth() + 1);
  }
  return end.toISOString().slice(0, 10);
}

/**
 * Converts a YYYY-MM-DD date string to a UTC Date object at 00:00:00.000Z.
 */
export function dateKeyToUtcDate(dateKey: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return new Date(`${dateKey}T00:00:00.000Z`);
  }
  return new Date(dateKey);
}

/**
 * Formats a Date or ISO string to YYYY-MM-DD for <input type="date">.
 */
export function toDateInputValue(date: Date | string | null | undefined): string {
  if (!date) return "";
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}
