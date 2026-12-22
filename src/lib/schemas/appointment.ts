import { z } from "zod";
import { isValidPhone } from "@/lib/phone";
import { isValidDateKey, isValidTimeKey } from "@/lib/scheduling/working-hours";

export const appointmentStatusEnum = z.enum([
  "PENDING",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
  "RESCHEDULED",
]);

export const appointmentActionStatusEnum = z.enum([
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
]);

export const paymentMethodEnum = z.enum(["CASH", "CARD", "TRANSFER", "OTHER"]);

export const confirmationMethodEnum = z.enum([
  "MANUAL_CRM",
  "WHATSAPP_MANUAL",
  "PBX_DTMF",
]);

export const bookingStepSchema = z.object({
  serviceId: z.string().trim().min(1, "Hizmet seçmelisiniz."),
  staffId: z.string().trim().min(1, "Uzman seçmelisiniz."),
});

const dateKeySchema = z
  .string()
  .trim()
  .refine((val) => isValidDateKey(val), {
    message: "Geçerli bir tarih seçiniz (YYYY-AA-GG).",
  });

const timeKeySchema = z
  .string()
  .trim()
  .refine((val) => isValidTimeKey(val), {
    message: "Geçerli bir saat seçiniz (SS:dd).",
  });

export const createAppointmentSchema = z.object({
  customerId: z.string().trim().min(1, "Müşteri seçmelisiniz."),
  steps: z
    .array(bookingStepSchema)
    .min(1, "En az bir hizmet eklemelisiniz.")
    .max(10, "Tek seferde en fazla 10 hizmet eklenebilir."),
  date: dateKeySchema,
  startTime: timeKeySchema,
  notes: z.string().trim().max(500, "Not en fazla 500 karakter olabilir.").optional(),
  callScenarioId: z
    .string()
    .trim()
    .regex(/^\d+$/, "Geçersiz senaryo kimliği.")
    .nullable()
    .optional(),
});

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;

export const newCustomerAppointmentSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Ad soyad en az 2 karakter olmalıdır.")
    .max(120, "Ad soyad en fazla 120 karakter olabilir."),
  phone: z
    .string()
    .trim()
    .min(10, "Geçerli bir telefon numarası giriniz.")
    .max(24, "Telefon numarası çok uzun.")
    .refine((val) => isValidPhone(val), {
      message: "Geçerli bir telefon numarası giriniz (ör. 0532 123 45 67).",
    }),
  email: z
    .string()
    .trim()
    .max(120)
    .refine((val) => !val || z.string().email().safeParse(val).success, {
      message: "Geçerli bir e-posta adresi giriniz.",
    })
    .optional(),
  steps: z
    .array(bookingStepSchema)
    .min(1, "En az bir hizmet eklemelisiniz.")
    .max(10, "Tek seferde en fazla 10 hizmet eklenebilir."),
  date: dateKeySchema,
  startTime: timeKeySchema,
  notes: z.string().trim().max(500, "Not en fazla 500 karakter olabilir.").optional(),
  callScenarioId: z
    .string()
    .trim()
    .regex(/^\d+$/, "Geçersiz senaryo kimliği.")
    .nullable()
    .optional(),
});

export type NewCustomerAppointmentInput = z.infer<typeof newCustomerAppointmentSchema>;

export const appointmentStatusSchema = z.object({
  groupId: z.string().trim().min(1, "Randevu grubu bulunamadı."),
  status: appointmentActionStatusEnum,
  confirmationMethod: confirmationMethodEnum.optional(),
  cancelledReason: z.string().trim().max(300).optional(),
  paymentMethod: paymentMethodEnum.optional(),
});

export type AppointmentStatusInput = z.infer<typeof appointmentStatusSchema>;

export const rescheduleAppointmentSchema = z.object({
  groupId: z.string().trim().min(1, "Randevu grubu bulunamadı."),
  newDate: dateKeySchema,
  newStartTime: timeKeySchema,
  newStaffId: z.string().trim().optional(),
  preserveSnapshots: z.boolean().optional().default(true),
  notes: z.string().trim().max(500).optional(),
});

export type RescheduleAppointmentInput = z.infer<typeof rescheduleAppointmentSchema>;

export const markWhatsappSentSchema = z.object({
  groupId: z.string().trim().min(1, "Randevu grubu bulunamadı."),
  templateId: z.string().trim().max(80).optional(),
});

export type MarkWhatsappSentInput = z.infer<typeof markWhatsappSentSchema>;

export const publicBookingSchema = z.object({
  customerFullName: z
    .string()
    .trim()
    .min(2, "Ad soyad en az 2 karakter olmalıdır.")
    .max(120, "Ad soyad en fazla 120 karakter olabilir."),
  customerPhone: z
    .string()
    .trim()
    .min(10, "Geçerli bir telefon numarası giriniz.")
    .max(24, "Telefon numarası çok uzun.")
    .refine((val) => isValidPhone(val), {
      message: "Geçerli bir telefon numarası giriniz.",
    }),
  customerEmail: z
    .string()
    .trim()
    .max(120)
    .refine((val) => !val || z.string().email().safeParse(val).success, {
      message: "Geçerli bir e-posta adresi giriniz.",
    })
    .optional()
    .default(""),
  date: dateKeySchema,
  startTime: timeKeySchema,
  steps: z
    .array(bookingStepSchema)
    .min(1, "En az bir hizmet seçmelisiniz.")
    .max(10, "Tek seferde en fazla 10 hizmet seçilebilir."),
  notes: z.string().trim().max(500).optional(),
});

export type PublicBookingInput = z.infer<typeof publicBookingSchema>;
