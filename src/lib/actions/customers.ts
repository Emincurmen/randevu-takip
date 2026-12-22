"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { assertPermission } from "@/lib/auth/guards";
import { logActivity } from "@/lib/audit";
import { computeChurnRisk } from "@/lib/analytics/churn";
import { formatDisplayPhone, normalizePhone } from "@/lib/phone";
import { replanCustomerFutureAppointments } from "@/lib/santral/appointment-calls";
import {
  addCustomerNoteSchema,
  buildDeterministicAiSummary,
  createCustomerSchema,
  updateCustomerAiProfileSchema,
  updateCustomerSchema,
  type AddCustomerNoteInput,
  type CreateCustomerInput,
  type UpdateCustomerAiProfileInput,
  type UpdateCustomerInput,
} from "@/lib/schemas/customer";

type ActionResult<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

function parseBirthDate(raw: string): Date | null {
  if (!raw) return null;
  const parsed = new Date(`${raw}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

export async function createCustomer(
  input: CreateCustomerInput
): Promise<ActionResult<{ customerId: string; fullName: string }>> {
  const user = await getSessionUser();
  const guard = assertPermission(user, "customers_manage");
  if (!guard.ok) return guard;
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return { ok: false, error: "İşletme oturumu bulunamadı." };
  }

  const parsed = createCustomerSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? "Form bilgilerini kontrol edin.";
    return { ok: false, error: first };
  }

  const data = parsed.data;
  const phoneNormalized = normalizePhone(data.phone);
  if (!phoneNormalized) {
    return { ok: false, error: "Geçerli bir telefon numarası girin." };
  }

  const existing = await db.customer.findUnique({
    where: {
      tenantId_phoneNormalized: {
        tenantId: user.tenantId,
        phoneNormalized,
      },
    },
    select: { id: true, fullName: true, isArchived: true },
  });

  if (existing) {
    const statusHint = existing.isArchived ? " (arşivde)" : "";
    return {
      ok: false,
      error: `Bu telefon numarası zaten kayıtlı: ${existing.fullName}${statusHint}.`,
    };
  }

  const created = await db.customer.create({
    data: {
      tenantId: user.tenantId,
      fullName: data.fullName,
      phoneRaw: formatDisplayPhone(phoneNormalized),
      phoneNormalized,
      email: data.email,
      birthDate: parseBirthDate(data.birthDate),
      gender: data.gender,
      tags: data.tags,
      createdBy: user.fullName,
    },
    select: { id: true, fullName: true },
  });

  await logActivity({
    tenantId: user.tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: "customer_created",
    targetType: "Customer",
    targetId: created.id,
    targetLabel: created.fullName,
    description: `${created.fullName} kaydı oluşturuldu.`,
    metadata: {
      phoneNormalized,
      email: data.email || null,
      gender: data.gender,
      tags: data.tags,
    },
  });

  revalidatePath("/customers");
  revalidatePath("/");
  return { ok: true, customerId: created.id, fullName: created.fullName };
}

export async function updateCustomer(
  customerId: string,
  input: UpdateCustomerInput
): Promise<ActionResult<{ customerId: string }>> {
  const user = await getSessionUser();
  const guard = assertPermission(user, "customers_manage");
  if (!guard.ok) return guard;
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return { ok: false, error: "İşletme oturumu bulunamadı." };
  }

  const parsed = updateCustomerSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? "Form bilgilerini kontrol edin.";
    return { ok: false, error: first };
  }

  const existing = await db.customer.findFirst({
    where: { id: customerId, tenantId: user.tenantId },
  });
  if (!existing) {
    return { ok: false, error: "Müşteri kaydı bulunamadı." };
  }

  const data = parsed.data;
  const phoneNormalized = normalizePhone(data.phone);
  if (!phoneNormalized) {
    return { ok: false, error: "Geçerli bir telefon numarası girin." };
  }

  if (phoneNormalized !== existing.phoneNormalized) {
    const duplicate = await db.customer.findUnique({
      where: {
        tenantId_phoneNormalized: {
          tenantId: user.tenantId,
          phoneNormalized,
        },
      },
      select: { id: true, fullName: true, isArchived: true },
    });
    if (duplicate && duplicate.id !== customerId) {
      const statusHint = duplicate.isArchived ? " (arşivde)" : "";
      return {
        ok: false,
        error: `Bu telefon numarası başka bir müşteriye ait: ${duplicate.fullName}${statusHint}.`,
      };
    }
  }

  const nextBirthDate = parseBirthDate(data.birthDate);
  const formattedPhone = formatDisplayPhone(phoneNormalized);

  await db.customer.update({
    where: { id: existing.id },
    data: {
      fullName: data.fullName,
      phoneRaw: formattedPhone,
      phoneNormalized,
      email: data.email,
      birthDate: nextBirthDate,
      gender: data.gender,
      tags: data.tags,
    },
  });

  await logActivity({
    tenantId: user.tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: "customer_updated",
    targetType: "Customer",
    targetId: existing.id,
    targetLabel: data.fullName,
    description: `${data.fullName} temel bilgileri güncellendi.`,
    metadata: {
      before: {
        fullName: existing.fullName,
        phoneNormalized: existing.phoneNormalized,
        email: existing.email,
        gender: existing.gender,
        tags: existing.tags,
      },
      after: {
        fullName: data.fullName,
        phoneNormalized,
        email: data.email,
        gender: data.gender,
        tags: data.tags,
      },
    },
  });

  if (phoneNormalized !== existing.phoneNormalized && user.tenant.callModuleEnabled) {
    void replanCustomerFutureAppointments(user.tenantId, existing.id);
  }

  revalidatePath("/customers");
  revalidatePath(`/customers/${existing.id}`);
  revalidatePath("/");
  return { ok: true, customerId: existing.id };
}

export async function updateCustomerAiProfile(
  customerId: string,
  input: UpdateCustomerAiProfileInput
): Promise<ActionResult<{ aiProfileSummary: string }>> {
  const user = await getSessionUser();
  const guard = assertPermission(user, "customers_notes_traits");
  if (!guard.ok) return guard;
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return { ok: false, error: "İşletme oturumu bulunamadı." };
  }

  const parsed = updateCustomerAiProfileSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? "Profil bilgileri geçersiz.";
    return { ok: false, error: first };
  }

  const existing = await db.customer.findFirst({
    where: { id: customerId, tenantId: user.tenantId },
  });
  if (!existing) {
    return { ok: false, error: "Müşteri kaydı bulunamadı." };
  }

  const data = parsed.data;
  const { daysSinceLastVisit } = computeChurnRisk(existing, user.tenant.timezone);

  const aiProfileSummary = buildDeterministicAiSummary({
    communicationPreference: data.communicationPreference,
    preferredTimeOfDay: data.preferredTimeOfDay,
    priceSensitivity: data.priceSensitivity,
    positiveTraits: data.positiveTraits,
    negativeTraits: data.negativeTraits,
    allergiesOrSensitivities: data.allergiesOrSensitivities,
    avgDaysBetweenVisits: existing.avgDaysBetweenVisits,
    daysSinceLastVisit,
  });

  await db.customer.update({
    where: { id: existing.id },
    data: {
      positiveTraits: data.positiveTraits,
      negativeTraits: data.negativeTraits,
      communicationPreference: data.communicationPreference,
      preferredTimeOfDay: data.preferredTimeOfDay,
      priceSensitivity: data.priceSensitivity,
      allergiesOrSensitivities: data.allergiesOrSensitivities,
      goodTraitsNote: data.goodTraitsNote,
      badTraitsNote: data.badTraitsNote,
      tags: data.tags,
      aiProfileSummary,
    },
  });

  await logActivity({
    tenantId: user.tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: "customer_updated",
    targetType: "Customer",
    targetId: existing.id,
    targetLabel: existing.fullName,
    description: `${existing.fullName} karakter ve tercih profili güncellendi.`,
    metadata: {
      section: "ai_profile",
      positiveTraits: data.positiveTraits,
      negativeTraits: data.negativeTraits,
      communicationPreference: data.communicationPreference,
      preferredTimeOfDay: data.preferredTimeOfDay,
      priceSensitivity: data.priceSensitivity,
      hasAllergy: Boolean(data.allergiesOrSensitivities),
    },
  });

  revalidatePath("/customers");
  revalidatePath(`/customers/${existing.id}`);
  return { ok: true, aiProfileSummary };
}

export async function toggleCustomerArchive(
  customerId: string,
  isArchived: boolean
): Promise<ActionResult<{ isArchived: boolean }>> {
  const user = await getSessionUser();
  const guard = assertPermission(user, "customers_manage");
  if (!guard.ok) return guard;
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return { ok: false, error: "İşletme oturumu bulunamadı." };
  }

  const existing = await db.customer.findFirst({
    where: { id: customerId, tenantId: user.tenantId },
    select: { id: true, fullName: true, isArchived: true },
  });
  if (!existing) {
    return { ok: false, error: "Müşteri kaydı bulunamadı." };
  }

  await db.customer.update({
    where: { id: existing.id },
    data: { isArchived },
  });

  await logActivity({
    tenantId: user.tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: isArchived ? "customer_archived" : "customer_restored",
    targetType: "Customer",
    targetId: existing.id,
    targetLabel: existing.fullName,
    description: isArchived
      ? `${existing.fullName} arşivlendi.`
      : `${existing.fullName} arşivden geri yüklendi.`,
  });

  revalidatePath("/customers");
  revalidatePath(`/customers/${existing.id}`);
  revalidatePath("/");
  return { ok: true, isArchived };
}

export async function deleteCustomer(customerId: string): Promise<ActionResult> {
  const user = await getSessionUser();
  const guard = assertPermission(user, "customers_manage");
  if (!guard.ok) return guard;
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return { ok: false, error: "İşletme oturumu bulunamadı." };
  }
  if (user.role !== "ADMIN") {
    return {
      ok: false,
      error: "Kalıcı silme işlemi yalnızca işletme yöneticisi tarafından yapılabilir.",
    };
  }

  const existing = await db.customer.findFirst({
    where: { id: customerId, tenantId: user.tenantId },
    select: { id: true, fullName: true, phoneNormalized: true },
  });
  if (!existing) {
    return { ok: false, error: "Müşteri kaydı bulunamadı." };
  }

  await db.customer.delete({ where: { id: existing.id } });

  await logActivity({
    tenantId: user.tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: "customer_archived",
    targetType: "Customer",
    targetId: existing.id,
    targetLabel: existing.fullName,
    description: `${existing.fullName} kaydı kalıcı olarak silindi.`,
    metadata: { permanentDelete: true, phoneNormalized: existing.phoneNormalized },
  });

  revalidatePath("/customers");
  revalidatePath("/");
  return { ok: true };
}

export async function addCustomerNote(
  customerId: string,
  input: AddCustomerNoteInput
): Promise<
  ActionResult<{
    note: {
      id: string;
      type: "GENERAL" | "PREFERENCE" | "WARNING" | "FOLLOW_UP";
      text: string;
      isPinned: boolean;
      authorId: string;
      authorName: string;
      createdAt: string;
    };
  }>
> {
  const user = await getSessionUser();
  const guard = assertPermission(user, "customers_notes_traits");
  if (!guard.ok) return guard;
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return { ok: false, error: "İşletme oturumu bulunamadı." };
  }

  const parsed = addCustomerNoteSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? "Not metnini kontrol edin.";
    return { ok: false, error: first };
  }

  const customer = await db.customer.findFirst({
    where: { id: customerId, tenantId: user.tenantId },
    select: { id: true, fullName: true },
  });
  if (!customer) {
    return { ok: false, error: "Müşteri kaydı bulunamadı." };
  }

  const note = await db.customerNote.create({
    data: {
      tenantId: user.tenantId,
      customerId: customer.id,
      authorId: user.id,
      authorName: user.fullName,
      type: parsed.data.type,
      text: parsed.data.text,
      isPinned: parsed.data.isPinned,
    },
  });

  await logActivity({
    tenantId: user.tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: "customer_note_added",
    targetType: "Customer",
    targetId: customer.id,
    targetLabel: customer.fullName,
    description: `${customer.fullName} profiline yeni not eklendi.`,
    metadata: { noteId: note.id, type: note.type, isPinned: note.isPinned },
  });

  revalidatePath(`/customers/${customer.id}`);
  return {
    ok: true,
    note: {
      id: note.id,
      type: note.type,
      text: note.text,
      isPinned: note.isPinned,
      authorId: note.authorId,
      authorName: note.authorName,
      createdAt: note.createdAt.toISOString(),
    },
  };
}

export async function toggleCustomerNotePin(
  customerId: string,
  noteId: string
): Promise<ActionResult<{ isPinned: boolean }>> {
  const user = await getSessionUser();
  const guard = assertPermission(user, "customers_notes_traits");
  if (!guard.ok) return guard;
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return { ok: false, error: "İşletme oturumu bulunamadı." };
  }

  const existing = await db.customerNote.findFirst({
    where: { id: noteId, customerId, tenantId: user.tenantId },
  });
  if (!existing) {
    return { ok: false, error: "Not bulunamadı." };
  }

  const updated = await db.customerNote.update({
    where: { id: existing.id },
    data: { isPinned: !existing.isPinned },
    select: { isPinned: true },
  });

  revalidatePath(`/customers/${customerId}`);
  return { ok: true, isPinned: updated.isPinned };
}

export async function deleteCustomerNote(
  customerId: string,
  noteId: string
): Promise<ActionResult> {
  const user = await getSessionUser();
  const guard = assertPermission(user, "customers_notes_traits");
  if (!guard.ok) return guard;
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return { ok: false, error: "İşletme oturumu bulunamadı." };
  }

  const existing = await db.customerNote.findFirst({
    where: { id: noteId, customerId, tenantId: user.tenantId },
    include: { customer: { select: { fullName: true } } },
  });
  if (!existing) {
    return { ok: false, error: "Not bulunamadı." };
  }

  await db.customerNote.delete({ where: { id: existing.id } });

  await logActivity({
    tenantId: user.tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: "customer_note_deleted",
    targetType: "Customer",
    targetId: customerId,
    targetLabel: existing.customer.fullName,
    description: `${existing.customer.fullName} profilinden bir not silindi.`,
    metadata: { noteId: existing.id, type: existing.type },
  });

  revalidatePath(`/customers/${customerId}`);
  return { ok: true };
}
