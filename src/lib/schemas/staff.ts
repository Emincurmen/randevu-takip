import { z } from "zod";
import { ALL_PERMISSION_KEYS, type PermissionKey } from "@/lib/permissions";

const permissionKeySchema = z.enum(
  ALL_PERMISSION_KEYS as [PermissionKey, ...PermissionKey[]]
);

export const staffRoleSchema = z.enum(["ADMIN", "MANAGER", "STAFF"], {
  message: "Geçerli bir rol seçiniz.",
});

export const createStaffSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Ad soyad en az 2 karakter olmalıdır.")
    .max(100, "Ad soyad en fazla 100 karakter olabilir."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Geçerli bir e-posta adresi giriniz.")
    .max(150, "E-posta en fazla 150 karakter olabilir."),
  phone: z
    .string()
    .trim()
    .max(30, "Telefon numarası en fazla 30 karakter olabilir.")
    .optional()
    .default(""),
  role: staffRoleSchema,
  password: z
    .string()
    .min(8, "Şifre en az 8 karakter olmalıdır.")
    .max(128, "Şifre en fazla 128 karakter olabilir."),
  isBookable: z.boolean().default(true),
  serviceIds: z.array(z.string().min(1)).default([]),
});

export type CreateStaffInput = z.infer<typeof createStaffSchema>;

export const updateStaffSchema = z.object({
  id: z.string().min(1, "Çalışan kimliği gereklidir."),
  fullName: z
    .string()
    .trim()
    .min(2, "Ad soyad en az 2 karakter olmalıdır.")
    .max(100, "Ad soyad en fazla 100 karakter olabilir."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Geçerli bir e-posta adresi giriniz.")
    .max(150, "E-posta en fazla 150 karakter olabilir."),
  phone: z
    .string()
    .trim()
    .max(30, "Telefon numarası en fazla 30 karakter olabilir.")
    .optional()
    .default(""),
  role: staffRoleSchema,
  isBookable: z.boolean(),
  isActive: z.boolean(),
  serviceIds: z.array(z.string().min(1)).default([]),
});

export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;

export const resetStaffPasswordSchema = z.object({
  id: z.string().min(1, "Çalışan kimliği gereklidir."),
  newPassword: z
    .string()
    .min(8, "Yeni şifre en az 8 karakter olmalıdır.")
    .max(128, "Yeni şifre en fazla 128 karakter olabilir."),
});

export type ResetStaffPasswordInput = z.infer<typeof resetStaffPasswordSchema>;

export const updateStaffPermissionsSchema = z.object({
  id: z.string().min(1, "Çalışan kimliği gereklidir."),
  overrides: z.partialRecord(permissionKeySchema, z.boolean()).default({}),
});

export type UpdateStaffPermissionsInput = z.infer<
  typeof updateStaffPermissionsSchema
>;

export const toggleStaffActiveSchema = z.object({
  id: z.string().min(1, "Çalışan kimliği gereklidir."),
  isActive: z.boolean(),
});
