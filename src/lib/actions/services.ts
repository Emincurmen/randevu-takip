"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { assertPermission } from "@/lib/auth/guards";
import { logActivity } from "@/lib/audit";
import { serviceFormSchema, type ServiceFormInput } from "@/lib/schemas/service";

type ActionResult<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

async function resolveValidSpecialists(tenantId: string, requestedIds: string[]) {
  const uniqueIds = Array.from(new Set(requestedIds.filter(Boolean)));
  if (uniqueIds.length === 0) return [];
  const users = await db.user.findMany({
    where: {
      tenantId,
      id: { in: uniqueIds },
      isActive: true,
      isBookable: true,
    },
    select: { id: true, fullName: true },
  });
  return users;
}

export async function createService(
  input: ServiceFormInput
): Promise<ActionResult<{ serviceId: string }>> {
  const user = await getSessionUser();
  const guard = assertPermission(user, "services_manage");
  if (!guard.ok) return guard;
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return { ok: false, error: "İşletme oturumu bulunamadı." };
  }

  const parsed = serviceFormSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? "Form bilgilerini kontrol edin.";
    return { ok: false, error: first };
  }

  const data = parsed.data;
  const validSpecialists = await resolveValidSpecialists(user.tenantId, data.specialistIds);

  const created = await db.$transaction(async (tx) => {
    const svc = await tx.service.create({
      data: {
        tenantId: user.tenantId!,
        name: data.name,
        description: data.description,
        category: data.category,
        durationMinutes: data.durationMinutes,
        price: data.price,
        colorTag: data.colorTag || "#0284c7",
        isActive: data.isActive,
      },
      select: { id: true, name: true },
    });

    if (validSpecialists.length > 0) {
      await tx.serviceSpecialist.createMany({
        data: validSpecialists.map((sp) => ({
          serviceId: svc.id,
          userId: sp.id,
          tenantId: user.tenantId!,
        })),
        skipDuplicates: true,
      });
    }

    return svc;
  });

  await logActivity({
    tenantId: user.tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: "service_created",
    targetType: "Service",
    targetId: created.id,
    targetLabel: created.name,
    description: `${created.name} hizmeti oluşturuldu.`,
    metadata: {
      category: data.category,
      durationMinutes: data.durationMinutes,
      price: data.price,
      isActive: data.isActive,
      specialists: validSpecialists.map((s) => s.fullName),
    },
  });

  revalidatePath("/services");
  revalidatePath("/appointments");
  return { ok: true, serviceId: created.id };
}

export async function updateService(
  serviceId: string,
  input: ServiceFormInput
): Promise<ActionResult<{ serviceId: string }>> {
  const user = await getSessionUser();
  const guard = assertPermission(user, "services_manage");
  if (!guard.ok) return guard;
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return { ok: false, error: "İşletme oturumu bulunamadı." };
  }

  const parsed = serviceFormSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? "Form bilgilerini kontrol edin.";
    return { ok: false, error: first };
  }

  const existing = await db.service.findFirst({
    where: { id: serviceId, tenantId: user.tenantId },
    include: {
      specialists: {
        include: {
          user: { select: { id: true, fullName: true, isActive: true, isBookable: true } },
        },
      },
    },
  });
  if (!existing) {
    return { ok: false, error: "Hizmet kaydı bulunamadı." };
  }

  const data = parsed.data;
  const validSpecialists = await resolveValidSpecialists(user.tenantId, data.specialistIds);
  const oldPrice = Number(existing.price);
  const oldSpecialistNames = existing.specialists
    .filter((s) => s.user.isActive && s.user.isBookable)
    .map((s) => s.user.fullName)
    .sort();
  const newSpecialistNames = validSpecialists.map((s) => s.fullName).sort();

  await db.$transaction(async (tx) => {
    await tx.service.update({
      where: { id: existing.id },
      data: {
        name: data.name,
        description: data.description,
        category: data.category,
        durationMinutes: data.durationMinutes,
        price: data.price,
        colorTag: data.colorTag || "#0284c7",
        isActive: data.isActive,
      },
    });

    await tx.serviceSpecialist.deleteMany({
      where: { serviceId: existing.id, tenantId: user.tenantId! },
    });

    if (validSpecialists.length > 0) {
      await tx.serviceSpecialist.createMany({
        data: validSpecialists.map((sp) => ({
          serviceId: existing.id,
          userId: sp.id,
          tenantId: user.tenantId!,
        })),
        skipDuplicates: true,
      });
    }
  });

  const changes: string[] = [];
  if (existing.name !== data.name) changes.push("ad");
  if (existing.category !== data.category) changes.push("kategori");
  if (existing.durationMinutes !== data.durationMinutes) changes.push("süre");
  if (oldPrice !== data.price) changes.push("fiyat");
  if (existing.isActive !== data.isActive) changes.push("durum");
  if (oldSpecialistNames.join(",") !== newSpecialistNames.join(",")) {
    changes.push("uzmanlar");
  }

  await logActivity({
    tenantId: user.tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: "service_updated",
    targetType: "Service",
    targetId: existing.id,
    targetLabel: data.name,
    description:
      changes.length > 0
        ? `${data.name} hizmeti güncellendi (${changes.join(", ")}).`
        : `${data.name} hizmeti güncellendi.`,
    metadata: {
      before: {
        name: existing.name,
        category: existing.category,
        durationMinutes: existing.durationMinutes,
        price: oldPrice,
        isActive: existing.isActive,
        specialists: oldSpecialistNames,
      },
      after: {
        name: data.name,
        category: data.category,
        durationMinutes: data.durationMinutes,
        price: data.price,
        isActive: data.isActive,
        specialists: newSpecialistNames,
      },
    },
  });

  revalidatePath("/services");
  revalidatePath("/appointments");
  return { ok: true, serviceId: existing.id };
}

export async function toggleServiceActive(
  serviceId: string,
  isActive: boolean
): Promise<ActionResult<{ isActive: boolean }>> {
  const user = await getSessionUser();
  const guard = assertPermission(user, "services_manage");
  if (!guard.ok) return guard;
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return { ok: false, error: "İşletme oturumu bulunamadı." };
  }

  const existing = await db.service.findFirst({
    where: { id: serviceId, tenantId: user.tenantId },
    select: { id: true, name: true, isActive: true },
  });
  if (!existing) {
    return { ok: false, error: "Hizmet kaydı bulunamadı." };
  }

  await db.service.update({
    where: { id: existing.id },
    data: { isActive },
  });

  await logActivity({
    tenantId: user.tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: "service_updated",
    targetType: "Service",
    targetId: existing.id,
    targetLabel: existing.name,
    description: isActive
      ? `${existing.name} hizmeti aktifleştirildi.`
      : `${existing.name} hizmeti pasife alındı.`,
    metadata: {
      before: { isActive: existing.isActive },
      after: { isActive },
    },
  });

  revalidatePath("/services");
  revalidatePath("/appointments");
  return { ok: true, isActive };
}

export async function deleteService(serviceId: string): Promise<ActionResult> {
  const user = await getSessionUser();
  const guard = assertPermission(user, "services_manage");
  if (!guard.ok) return guard;
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return { ok: false, error: "İşletme oturumu bulunamadı." };
  }

  const existing = await db.service.findFirst({
    where: { id: serviceId, tenantId: user.tenantId },
    select: {
      id: true,
      name: true,
      category: true,
      durationMinutes: true,
      price: true,
    },
  });
  if (!existing) {
    return { ok: false, error: "Hizmet kaydı bulunamadı." };
  }

  await db.service.delete({ where: { id: existing.id } });

  await logActivity({
    tenantId: user.tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: "service_deleted",
    targetType: "Service",
    targetId: existing.id,
    targetLabel: existing.name,
    description: `${existing.name} hizmeti silindi.`,
    metadata: {
      category: existing.category,
      durationMinutes: existing.durationMinutes,
      price: Number(existing.price),
    },
  });

  revalidatePath("/services");
  revalidatePath("/appointments");
  return { ok: true };
}
