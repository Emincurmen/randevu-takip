"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/audit";
import { assertPermission } from "@/lib/auth/guards";
import { hashPassword } from "@/lib/auth/password";
import { getSessionUser, revokeUserSessions } from "@/lib/auth/session";
import {
  ALL_PERMISSION_KEYS,
  ROLE_LABELS_TR,
  hasPermission,
  resolvePermissions,
  type PermissionKey,
} from "@/lib/permissions";
import {
  createStaffSchema,
  resetStaffPasswordSchema,
  toggleStaffActiveSchema,
  updateStaffPermissionsSchema,
  updateStaffSchema,
  type CreateStaffInput,
  type ResetStaffPasswordInput,
  type UpdateStaffInput,
  type UpdateStaffPermissionsInput,
} from "@/lib/schemas/staff";

export type ActionResult<T = void> =
  | ({ ok: true } & (T extends void ? { data?: undefined } : { data: T }))
  | { ok: false; error: string };

async function getAuthorizedTenantActor() {
  const user = await getSessionUser();
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return {
      ok: false as const,
      error: "Oturum açmanız gerekiyor.",
    };
  }
  const perm = assertPermission(user, "staff_manage");
  if (!perm.ok) {
    return { ok: false as const, error: perm.error };
  }
  return { ok: true as const, user, tenantId: user.tenantId };
}

async function checkPlanStaffQuota(
  tenantId: string,
  excludeUserId?: string
): Promise<{ ok: true; currentActive: number; maxStaff: number } | { ok: false; error: string }> {
  const [subscription, currentActive] = await Promise.all([
    db.tenantSubscription.findUnique({
      where: { tenantId },
      include: { plan: { select: { name: true, maxStaff: true } } },
    }),
    db.user.count({
      where: {
        tenantId,
        isActive: true,
        ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
      },
    }),
  ]);

  const maxStaff = subscription?.plan.maxStaff ?? 5;
  if (currentActive >= maxStaff) {
    const planName = subscription?.plan.name ?? "Mevcut Paket";
    return {
      ok: false,
      error: `${planName} çalışan limitine (${maxStaff} aktif kullanıcı) ulaşıldı. Yeni çalışan eklemek veya aktifleştirmek için paketinizi yükseltin.`,
    };
  }

  return { ok: true, currentActive, maxStaff };
}

function getOverrideDiffKeys(
  rawOverrides: Partial<Record<PermissionKey, boolean>>,
  role: "ADMIN" | "MANAGER" | "STAFF"
): Record<string, boolean> {
  if (role === "ADMIN") return {};
  const defaults = resolvePermissions(role, {});
  const clean: Record<string, boolean> = {};
  for (const key of ALL_PERMISSION_KEYS) {
    const value = rawOverrides[key];
    if (typeof value === "boolean" && value !== defaults[key]) {
      clean[key] = value;
    }
  }
  return clean;
}

export async function createStaffAction(
  input: CreateStaffInput
): Promise<ActionResult<{ id: string }>> {
  const auth = await getAuthorizedTenantActor();
  if (!auth.ok) return auth;
  const { user: actor, tenantId } = auth;

  const parsed = createStaffSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Form bilgilerini kontrol ediniz.",
    };
  }
  const data = parsed.data;

  // Manager cannot create Admin accounts
  if (actor.role !== "ADMIN" && data.role === "ADMIN") {
    return {
      ok: false,
      error: "Müdür rolü Yönetici (Admin) hesabı oluşturamaz.",
    };
  }

  // Manager cannot assign a role whose default permissions exceed their own
  if (actor.role !== "ADMIN") {
    const roleDefaults = resolvePermissions(data.role, {});
    const disallowed = ALL_PERMISSION_KEYS.find(
      (k) => roleDefaults[k] && !hasPermission(actor, k)
    );
    if (disallowed) {
      return {
        ok: false,
        error: "Sahip olmadığınız yetkilere sahip bir rol atayamazsınız.",
      };
    }
  }

  const quota = await checkPlanStaffQuota(tenantId);
  if (!quota.ok) return quota;

  const existing = await db.user.findUnique({
    where: { email: data.email },
    select: { id: true },
  });
  if (existing) {
    return {
      ok: false,
      error: "Bu e-posta adresi ile kayıtlı bir kullanıcı zaten mevcut.",
    };
  }

  const validServices =
    data.serviceIds.length > 0
      ? await db.service.findMany({
          where: { tenantId, id: { in: data.serviceIds } },
          select: { id: true },
        })
      : [];

  const passwordHash = await hashPassword(data.password);

  try {
    const created = await db.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          tenantId,
          fullName: data.fullName,
          email: data.email,
          phone: data.phone,
          passwordHash,
          role: data.role,
          isActive: true,
          isBookable: data.isBookable,
          permissions: {},
        },
        select: { id: true, fullName: true, email: true, role: true },
      });

      if (validServices.length > 0) {
        await tx.serviceSpecialist.createMany({
          data: validServices.map((s) => ({
            tenantId,
            serviceId: s.id,
            userId: newUser.id,
          })),
          skipDuplicates: true,
        });
      }

      await logActivity(
        {
          tenantId,
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: "staff_created",
          targetType: "user",
          targetId: newUser.id,
          targetLabel: newUser.fullName,
          description: `${newUser.fullName} (${ROLE_LABELS_TR[newUser.role]}) çalışan olarak eklendi.`,
          metadata: {
            after: {
              fullName: newUser.fullName,
              email: newUser.email,
              role: newUser.role,
              isBookable: data.isBookable,
              serviceCount: validServices.length,
            },
          },
        },
        tx
      );

      return newUser;
    });

    revalidatePath("/staff");
    return { ok: true, data: { id: created.id } };
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return {
        ok: false,
        error: "Bu e-posta adresi zaten kullanımda.",
      };
    }
    console.error("[createStaffAction]", err);
    return { ok: false, error: "Çalışan oluşturulurken bir hata oluştu." };
  }
}

export async function updateStaffAction(
  input: UpdateStaffInput
): Promise<ActionResult> {
  const auth = await getAuthorizedTenantActor();
  if (!auth.ok) return auth;
  const { user: actor, tenantId } = auth;

  const parsed = updateStaffSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Form bilgilerini kontrol ediniz.",
    };
  }
  const data = parsed.data;

  const target = await db.user.findFirst({
    where: { id: data.id, tenantId },
    include: {
      serviceSpecialists: { select: { serviceId: true } },
    },
  });
  if (!target) {
    return { ok: false, error: "Çalışan bulunamadı." };
  }

  // Manager cannot edit Admin or promote anyone to Admin
  if (actor.role !== "ADMIN") {
    if (target.role === "ADMIN") {
      return {
        ok: false,
        error: "Müdür rolü Yönetici (Admin) hesabını düzenleyemez.",
      };
    }
    if (data.role === "ADMIN") {
      return {
        ok: false,
        error: "Müdür rolü bir kullanıcıyı Yönetici (Admin) yapamaz.",
      };
    }
  }

  // Prevent self-deactivation or self-demotion removing own staff_manage
  if (target.id === actor.id) {
    if (!data.isActive) {
      return {
        ok: false,
        error: "Kendi hesabınızı pasife alamazsınız.",
      };
    }
    const nextPerms = resolvePermissions(data.role, target.permissions);
    if (!nextPerms.staff_manage) {
      return {
        ok: false,
        error: "Kendi çalışan yönetimi yetkinizi kaldıracak rol değişikliği yapamazsınız.",
      };
    }
  }

  // Check plan quota when reactivating
  if (!target.isActive && data.isActive) {
    const quota = await checkPlanStaffQuota(tenantId, target.id);
    if (!quota.ok) return quota;
  }

  // Unique email check
  if (data.email !== target.email) {
    const existing = await db.user.findUnique({
      where: { email: data.email },
      select: { id: true },
    });
    if (existing && existing.id !== target.id) {
      return {
        ok: false,
        error: "Bu e-posta adresi başka bir kullanıcı tarafından kullanılıyor.",
      };
    }
  }

  const validServices =
    data.serviceIds.length > 0
      ? await db.service.findMany({
          where: { tenantId, id: { in: data.serviceIds } },
          select: { id: true },
        })
      : [];

  const wasActive = target.isActive;
  const shouldRevoke = wasActive && !data.isActive;

  try {
    await db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: {
          fullName: data.fullName,
          email: data.email,
          phone: data.phone,
          role: data.role,
          isBookable: data.isBookable,
          isActive: data.isActive,
          // Reset custom overrides if role changed so defaults stay coherent
          ...(data.role !== target.role ? { permissions: {} } : {}),
        },
      });

      await tx.serviceSpecialist.deleteMany({
        where: { tenantId, userId: target.id },
      });

      if (validServices.length > 0) {
        await tx.serviceSpecialist.createMany({
          data: validServices.map((s) => ({
            tenantId,
            serviceId: s.id,
            userId: target.id,
          })),
          skipDuplicates: true,
        });
      }

      if (shouldRevoke) {
        await tx.session.deleteMany({ where: { userId: target.id } });
      }

      await logActivity(
        {
          tenantId,
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: shouldRevoke ? "staff_deactivated" : "staff_updated",
          targetType: "user",
          targetId: target.id,
          targetLabel: data.fullName,
          description: shouldRevoke
            ? `${data.fullName} pasife alındı ve oturumları sonlandırıldı.`
            : `${data.fullName} bilgileri güncellendi.`,
          metadata: {
            before: {
              fullName: target.fullName,
              email: target.email,
              phone: target.phone,
              role: target.role,
              isBookable: target.isBookable,
              isActive: target.isActive,
              serviceCount: target.serviceSpecialists.length,
            },
            after: {
              fullName: data.fullName,
              email: data.email,
              phone: data.phone,
              role: data.role,
              isBookable: data.isBookable,
              isActive: data.isActive,
              serviceCount: validServices.length,
            },
          },
        },
        tx
      );
    });

    if (shouldRevoke) {
      await revokeUserSessions(target.id);
    }

    revalidatePath("/staff");
    return { ok: true };
  } catch (err) {
    console.error("[updateStaffAction]", err);
    return { ok: false, error: "Çalışan güncellenirken bir hata oluştu." };
  }
}

export async function toggleStaffActiveAction(
  id: string,
  isActive: boolean
): Promise<ActionResult> {
  const auth = await getAuthorizedTenantActor();
  if (!auth.ok) return auth;
  const { user: actor, tenantId } = auth;

  const parsed = toggleStaffActiveSchema.safeParse({ id, isActive });
  if (!parsed.success) {
    return { ok: false, error: "Geçersiz istek." };
  }

  const target = await db.user.findFirst({
    where: { id: parsed.data.id, tenantId },
    select: { id: true, fullName: true, role: true, isActive: true },
  });
  if (!target) {
    return { ok: false, error: "Çalışan bulunamadı." };
  }

  if (target.id === actor.id && !parsed.data.isActive) {
    return { ok: false, error: "Kendi hesabınızı pasife alamazsınız." };
  }

  if (actor.role !== "ADMIN" && target.role === "ADMIN") {
    return {
      ok: false,
      error: "Müdür rolü Yönetici (Admin) hesabının durumunu değiştiremez.",
    };
  }

  if (!target.isActive && parsed.data.isActive) {
    const quota = await checkPlanStaffQuota(tenantId, target.id);
    if (!quota.ok) return quota;
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: { isActive: parsed.data.isActive },
      });

      if (!parsed.data.isActive) {
        await tx.session.deleteMany({ where: { userId: target.id } });
      }

      await logActivity(
        {
          tenantId,
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: parsed.data.isActive ? "staff_updated" : "staff_deactivated",
          targetType: "user",
          targetId: target.id,
          targetLabel: target.fullName,
          description: parsed.data.isActive
            ? `${target.fullName} aktifleştirildi.`
            : `${target.fullName} pasife alındı ve oturumları sonlandırıldı.`,
          metadata: {
            before: { isActive: target.isActive },
            after: { isActive: parsed.data.isActive },
          },
        },
        tx
      );
    });

    if (!parsed.data.isActive) {
      await revokeUserSessions(target.id);
    }

    revalidatePath("/staff");
    return { ok: true };
  } catch (err) {
    console.error("[toggleStaffActiveAction]", err);
    return { ok: false, error: "Durum güncellenirken bir hata oluştu." };
  }
}

export async function resetStaffPasswordAction(
  input: ResetStaffPasswordInput
): Promise<ActionResult> {
  const auth = await getAuthorizedTenantActor();
  if (!auth.ok) return auth;
  const { user: actor, tenantId } = auth;

  const parsed = resetStaffPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Geçerli bir şifre giriniz.",
    };
  }

  const target = await db.user.findFirst({
    where: { id: parsed.data.id, tenantId },
    select: { id: true, fullName: true, role: true },
  });
  if (!target) {
    return { ok: false, error: "Çalışan bulunamadı." };
  }

  if (actor.role !== "ADMIN" && target.role === "ADMIN") {
    return {
      ok: false,
      error: "Müdür rolü Yönetici (Admin) şifresini sıfırlayamaz.",
    };
  }

  const passwordHash = await hashPassword(parsed.data.newPassword);

  try {
    await db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: { passwordHash },
      });

      await tx.session.deleteMany({ where: { userId: target.id } });

      await logActivity(
        {
          tenantId,
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: "staff_password_reset",
          targetType: "user",
          targetId: target.id,
          targetLabel: target.fullName,
          description: `${target.fullName} şifresi sıfırlandı ve tüm oturumları kapatıldı.`,
        },
        tx
      );
    });

    await revokeUserSessions(target.id);
    revalidatePath("/staff");
    return { ok: true };
  } catch (err) {
    console.error("[resetStaffPasswordAction]", err);
    return { ok: false, error: "Şifre sıfırlanırken bir hata oluştu." };
  }
}

export async function updateStaffPermissionsAction(
  input: UpdateStaffPermissionsInput
): Promise<ActionResult> {
  const auth = await getAuthorizedTenantActor();
  if (!auth.ok) return auth;
  const { user: actor, tenantId } = auth;

  const parsed = updateStaffPermissionsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Yetki bilgileri geçersiz.",
    };
  }

  const target = await db.user.findFirst({
    where: { id: parsed.data.id, tenantId },
    select: { id: true, fullName: true, role: true, permissions: true },
  });
  if (!target) {
    return { ok: false, error: "Çalışan bulunamadı." };
  }

  if (target.role === "ADMIN") {
    return {
      ok: false,
      error: "Yönetici (Admin) hesabı tüm yetkilere sahiptir ve kısıtlanamaz.",
    };
  }

  if (actor.role !== "ADMIN" && target.id === actor.id) {
    const nextSelf = resolvePermissions(target.role, parsed.data.overrides);
    if (!nextSelf.staff_manage) {
      return {
        ok: false,
        error: "Kendi çalışan yönetimi yetkinizi kaldıramazsınız.",
      };
    }
  }

  const beforeResolved = resolvePermissions(target.role, target.permissions);
  const cleanOverrides = getOverrideDiffKeys(parsed.data.overrides, target.role);
  const afterResolved = resolvePermissions(target.role, cleanOverrides);

  // Manager cannot grant permissions they don't hold
  if (actor.role !== "ADMIN") {
    for (const key of ALL_PERMISSION_KEYS) {
      const wasGranted = beforeResolved[key];
      const willGrant = afterResolved[key];
      if (!wasGranted && willGrant && !hasPermission(actor, key)) {
        return {
          ok: false,
          error: "Sahip olmadığınız bir yetkiyi başka bir kullanıcıya tanımlayamazsınız.",
        };
      }
    }
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: { permissions: cleanOverrides },
      });

      const changedBefore: Partial<Record<PermissionKey, boolean>> = {};
      const changedAfter: Partial<Record<PermissionKey, boolean>> = {};
      for (const key of ALL_PERMISSION_KEYS) {
        if (beforeResolved[key] !== afterResolved[key]) {
          changedBefore[key] = beforeResolved[key];
          changedAfter[key] = afterResolved[key];
        }
      }

      await logActivity(
        {
          tenantId,
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: "user_permissions_updated",
          targetType: "user",
          targetId: target.id,
          targetLabel: target.fullName,
          description: `${target.fullName} yetki ayarları güncellendi.`,
          metadata: {
            before: changedBefore,
            after: changedAfter,
            overrideCount: Object.keys(cleanOverrides).length,
          },
        },
        tx
      );
    });

    revalidatePath("/staff");
    return { ok: true };
  } catch (err) {
    console.error("[updateStaffPermissionsAction]", err);
    return { ok: false, error: "Yetkiler kaydedilirken bir hata oluştu." };
  }
}

export async function resetStaffPermissionsAction(
  id: string
): Promise<ActionResult> {
  const auth = await getAuthorizedTenantActor();
  if (!auth.ok) return auth;
  const { user: actor, tenantId } = auth;

  const target = await db.user.findFirst({
    where: { id, tenantId },
    select: { id: true, fullName: true, role: true, permissions: true },
  });
  if (!target) {
    return { ok: false, error: "Çalışan bulunamadı." };
  }

  if (target.role === "ADMIN") {
    return { ok: true };
  }

  const beforeResolved = resolvePermissions(target.role, target.permissions);
  const afterResolved = resolvePermissions(target.role, {});

  if (actor.role !== "ADMIN") {
    for (const key of ALL_PERMISSION_KEYS) {
      if (!beforeResolved[key] && afterResolved[key] && !hasPermission(actor, key)) {
        return {
          ok: false,
          error: "Sahip olmadığınız bir yetkiyi varsayılana sıfırlayarak tanımlayamazsınız.",
        };
      }
    }
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: { permissions: {} },
      });

      await logActivity(
        {
          tenantId,
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: "user_permissions_updated",
          targetType: "user",
          targetId: target.id,
          targetLabel: target.fullName,
          description: `${target.fullName} yetkileri rol varsayılanına (${ROLE_LABELS_TR[target.role]}) sıfırlandı.`,
          metadata: {
            before: beforeResolved,
            after: afterResolved,
            resetToRoleDefault: true,
          },
        },
        tx
      );
    });

    revalidatePath("/staff");
    return { ok: true };
  } catch (err) {
    console.error("[resetStaffPermissionsAction]", err);
    return { ok: false, error: "Yetkiler sıfırlanırken bir hata oluştu." };
  }
}

export async function deleteStaffAction(id: string): Promise<ActionResult> {
  const auth = await getAuthorizedTenantActor();
  if (!auth.ok) return auth;
  const { user: actor, tenantId } = auth;

  const target = await db.user.findFirst({
    where: { id, tenantId },
    select: { id: true, fullName: true, email: true, role: true },
  });
  if (!target) {
    return { ok: false, error: "Çalışan bulunamadı." };
  }

  if (target.id === actor.id) {
    return { ok: false, error: "Kendi hesabınızı silemezsiniz." };
  }

  if (actor.role !== "ADMIN" && target.role === "ADMIN") {
    return {
      ok: false,
      error: "Müdür rolü Yönetici (Admin) hesabını silemez.",
    };
  }

  // Block deletion if staff has open PENDING / CONFIRMED appointments
  const openCount = await db.appointment.count({
    where: {
      tenantId,
      staffId: target.id,
      status: { in: ["PENDING", "CONFIRMED"] },
    },
  });

  if (openCount > 0) {
    return {
      ok: false,
      error: `Bu çalışanın ${openCount} adet açık (bekleyen veya onaylı) randevusu bulunuyor. Silmeden önce randevuları başka bir uzmana aktarın veya kapatın.`,
    };
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.serviceSpecialist.deleteMany({
        where: { tenantId, userId: target.id },
      });
      await tx.session.deleteMany({
        where: { userId: target.id },
      });
      await tx.user.delete({
        where: { id: target.id },
      });

      await logActivity(
        {
          tenantId,
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: "user_deleted",
          targetType: "user",
          targetId: target.id,
          targetLabel: target.fullName,
          description: `${target.fullName} (${target.email}) hesabı kalıcı olarak silindi.`,
          metadata: {
            before: {
              fullName: target.fullName,
              email: target.email,
              role: target.role,
            },
          },
        },
        tx
      );
    });

    revalidatePath("/staff");
    return { ok: true };
  } catch (err) {
    console.error("[deleteStaffAction]", err);
    return { ok: false, error: "Çalışan silinirken bir hata oluştu." };
  }
}
