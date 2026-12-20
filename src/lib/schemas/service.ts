import { z } from "zod";

export const SERVICE_COLOR_PRESETS = [
  { label: "Okyanus", value: "#0284c7" },
  { label: "Zümrüt", value: "#059669" },
  { label: "İndigo", value: "#4f46e5" },
  { label: "Gül", value: "#be185d" },
  { label: "Amber", value: "#d97706" },
  { label: "Mor", value: "#7c3aed" },
  { label: "Turkuaz", value: "#0d9488" },
  { label: "Mercan", value: "#e11d48" },
  { label: "Arduvaz", value: "#475569" },
] as const;

export const serviceFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Hizmet adı en az 2 karakter olmalıdır.")
    .max(120, "Hizmet adı en fazla 120 karakter olabilir."),
  description: z
    .string()
    .trim()
    .max(600, "Açıklama en fazla 600 karakter olabilir.")
    .optional()
    .default(""),
  category: z
    .string()
    .trim()
    .min(1, "Kategori zorunludur.")
    .max(60, "Kategori en fazla 60 karakter olabilir."),
  durationMinutes: z.preprocess(
    (val) => {
      if (val === "" || val === null || val === undefined) return NaN;
      if (typeof val === "number") return val;
      if (typeof val === "string") return Number(val.trim());
      return NaN;
    },
    z
      .number({ message: "Geçerli bir süre girin." })
      .refine((n) => Number.isFinite(n), { message: "Geçerli bir süre girin." })
      .int("Süre tam sayı olmalıdır.")
      .min(5, "Süre en az 5 dakika olmalıdır.")
      .max(480, "Süre en fazla 480 dakika olabilir.")
  ),
  price: z.preprocess(
    (val) => {
      if (val === "" || val === null || val === undefined) return NaN;
      if (typeof val === "number") return val;
      if (typeof val === "string") {
        const cleaned = val.trim().replace(",", ".");
        return cleaned === "" ? NaN : Number(cleaned);
      }
      return NaN;
    },
    z
      .number({ message: "Geçerli bir fiyat girin." })
      .refine((n) => Number.isFinite(n), { message: "Geçerli bir fiyat girin." })
      .min(0, "Fiyat negatif olamaz.")
      .max(1_000_000, "Fiyat çok yüksek görünüyor.")
  ),
  colorTag: z
    .string()
    .trim()
    .refine((v) => v === "" || /^#[0-9a-fA-F]{6}$/.test(v), {
      message: "Geçerli bir renk kodu seçin.",
    })
    .optional()
    .default("#0284c7"),
  isActive: z.boolean().optional().default(true),
  specialistIds: z.array(z.string().trim().min(1)).optional().default([]),
});

export type ServiceFormInput = z.input<typeof serviceFormSchema>;
export type ServiceFormParsed = z.output<typeof serviceFormSchema>;
