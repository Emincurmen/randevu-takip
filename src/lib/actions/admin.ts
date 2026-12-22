"use server";

import { revalidatePath } from "next/cache";
import { Prisma, type InvoiceStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/audit";
import { hashPassword } from "@/lib/auth/password";
import {
  getSessionUser,
  revokeTenantSessions,
  revokeUserSessions,
  type SessionUser,
} from "@/lib/auth/session";
import { ROLE_DEFAULT_PERMISSIONS } from "@/lib/permissions";
import { ensureDefaultScenario } from "@/lib/santral/appointment-calls";
import { syncFirmByTenantId } from "@/lib/santral/sync-firm";
import { runAutoCompleteAllTenants } from "@/lib/scheduling/auto-complete";
import {
  DEFAULT_SCHEDULING_SETTINGS,
  DEFAULT_WORKING_HOURS,
} from "@/lib/scheduling/working-hours";
import { BUSINESS_TYPE_PRESETS } from "@/lib/terminology";
import { DEFAULT_THEME_CONFIG } from "@/lib/theme";
import {
  createInvoiceSchema,
  createTenantSchema,
  dateKeyToUtcDate,
  planSchema,
  resetTenantUserPasswordSchema,
  updateInvoiceStatusSchema,
  updateSubscriptionSchema,
  updateTenantInfoSchema,
  updateTenantModulesSchema,
  type CreateInvoiceInput,
  type CreateTenantInput,
  type PlanInput,
  type UpdateSubscriptionInput,
  type UpdateTenantInfoInput,
  type UpdateTenantModulesInput,
} from "@/lib/schemas/admin";

type ActionResult<T = undefined> =
  | (T extends undefined ? { ok: true } : { ok: true; data: T })
  | { ok: false; error: string };

async function assertSuperAdminSession(): Promise<
  { ok: true; user: SessionUser } | { ok: false; error: string }
> {
  const user = await getSessionUser();
  if (!user) {
    return { ok: false, error: "Oturum açmanız gerekiyor." };
  }
  if (!user.isSuperAdmin) {
    return { ok: false, error: "Bu işlem için Süper Admin yetkisi gerekiyor." };
  }
  return { ok: true, user };
}

function getFirstZodError(err: { issues: { message: string }[] }): string {
  return err.issues[0]?.message ?? "Girilen bilgiler geçersiz.";
}

function isPrismaUniqueError(err: unknown): err is Prisma.PrismaClientKnownRequestError {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
  );
}

function revalidateAdminPaths(tenantId?: string) {
  revalidatePath("/admin");
  revalidatePath("/admin/tenants");
  revalidatePath("/admin/plans");
  revalidatePath("/admin/billing");
  revalidatePath("/admin/logs");
  revalidatePath("/admin/health");
  if (tenantId) {
    revalidatePath(`/admin/tenants/${tenantId}`);
  }
}

// ---------------------------------------------------------------------------
// 1. Tenant Creation (Atomic Transaction)
// ---------------------------------------------------------------------------

export async function createTenantAction(
  raw: CreateTenantInput
): Promise<ActionResult<{ tenantId: string }>> {
  const auth = await assertSuperAdminSession();
  if (!auth.ok) return auth;

  const parsed = createTenantSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: getFirstZodError(parsed.error) };
  }
  const input = parsed.data;

  const startsAt = dateKeyToUtcDate(input.startsAt);
  const endsAt = dateKeyToUtcDate(input.endsAt);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    return { ok: false, error: "Geçersiz abonelik tarih aralığı." };
  }
  if (endsAt <= startsAt) {
    return {
      ok: false,
      error: "Abonelik bitiş tarihi başlangıç tarihinden sonra olmalıdır.",
    };
  }

  const plan = await db.subscriptionPlan.findUnique({
    where: { id: input.planId },
  });
  if (!plan) {
    return { ok: false, error: "Seçilen abonelik planı bulunamadı." };
  }

  const existingSlug = await db.tenant.findUnique({
    where: { slug: input.slug },
    select: { id: true },
  });
  if (existingSlug) {
    return { ok: false, error: "Bu slug başka bir işletme tarafından kullanılıyor." };
  }

  const existingEmail = await db.user.findUnique({
    where: { email: input.adminEmail },
    select: { id: true },
  });
  if (existingEmail) {
    return { ok: false, error: "Bu yönetici e-posta adresi zaten kayıtlı." };
  }

  const passwordHash = await hashPassword(input.adminPassword);
  const terminologyPreset =
    BUSINESS_TYPE_PRESETS[input.businessType] ?? BUSINESS_TYPE_PRESETS.CUSTOM;

  try {
    const tenantId = await db.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: input.name,
          slug: input.slug,
          businessType: input.businessType,
          terminology: terminologyPreset as unknown as Prisma.InputJsonValue,
          phone: input.phone,
          email: input.email,
          address: input.address,
          timezone: input.timezone,
          currency: input.currency,
          isActive: true,
        },
      });

      await tx.tenantSettings.create({
        data: {
          tenantId: tenant.id,
          workingHours: DEFAULT_WORKING_HOURS as unknown as Prisma.InputJsonValue,
          serviceRecoveryMinutes: DEFAULT_SCHEDULING_SETTINGS.serviceRecoveryMinutes,
          schedulingSlotMinutes: DEFAULT_SCHEDULING_SETTINGS.schedulingSlotMinutes,
          crossStaffTransitionMinutes:
            DEFAULT_SCHEDULING_SETTINGS.crossStaffTransitionMinutes,
          autoCompleteEnabled: true,
          autoCompleteGraceMinutes: 0,
          whatsappDefaultTemplateId: "polite_confirmation",
          whatsappCustomTemplate: "",
          themeConfig: DEFAULT_THEME_CONFIG as unknown as Prisma.InputJsonValue,
          updatedById: auth.user.id,
        },
      });

      const subscription = await tx.tenantSubscription.create({
        data: {
          tenantId: tenant.id,
          planId: plan.id,
          billingCycle: input.billingCycle,
          status: input.subscriptionStatus,
          startsAt,
          endsAt,
          autoRenew: input.autoRenew,
          priceAmount: input.priceAmount,
          callModuleEnabled: input.callModuleEnabled,
          publicBookingEnabled: input.publicBookingEnabled,
          analyticsEnabled: input.analyticsEnabled,
          notes: input.subscriptionNotes,
          updatedById: auth.user.id,
        },
      });

      if (input.initialInvoiceMode !== "NONE" && input.priceAmount > 0) {
        const isPaid = input.initialInvoiceMode === "PAID";
        await tx.subscriptionInvoice.create({
          data: {
            tenantId: tenant.id,
            subscriptionId: subscription.id,
            planName: plan.name,
            billingCycle: input.billingCycle,
            amount: input.priceAmount,
            currency: input.currency,
            periodStart: startsAt,
            periodEnd: endsAt,
            status: isPaid ? "PAID" : "PENDING",
            paymentMethod: isPaid ? input.initialInvoicePaymentMethod || "Havale / EFT" : "",
            notes: "İşletme oluşturma sırasında kesilen ilk dönem faturası.",
            paidAt: isPaid ? new Date() : null,
          },
        });
      }

      await tx.user.create({
        data: {
          tenantId: tenant.id,
          isSuperAdmin: false,
          fullName: input.adminFullName,
          email: input.adminEmail,
          phone: input.adminPhone,
          passwordHash,
          role: "ADMIN",
          isActive: true,
          isBookable: true,
          permissions: ROLE_DEFAULT_PERMISSIONS.ADMIN as unknown as Prisma.InputJsonValue,
        },
      });

      await logActivity(
        {
          tenantId: tenant.id,
          actorId: auth.user.id,
          actorName: auth.user.fullName,
          actorRole: "SUPER_ADMIN",
          action: "tenant_created",
          targetType: "tenant",
          targetId: tenant.id,
          targetLabel: tenant.name,
          description: `Yeni işletme oluşturuldu (${plan.name}, ${input.billingCycle === "YEARLY" ? "Yıllık" : "Aylık"}).`,
          metadata: {
            slug: tenant.slug,
            businessType: input.businessType,
            planCode: plan.code,
            billingCycle: input.billingCycle,
            status: input.subscriptionStatus,
            priceAmount: input.priceAmount,
            adminEmail: input.adminEmail,
            initialInvoiceMode: input.initialInvoiceMode,
          },
        },
        tx
      );

      return tenant.id;
    });

    if (input.callModuleEnabled) {
      await ensureDefaultScenario(tenantId);
      void syncFirmByTenantId(tenantId);
    }

    revalidateAdminPaths(tenantId);
    return { ok: true, data: { tenantId } };
  } catch (err) {
    if (isPrismaUniqueError(err)) {
      return {
        ok: false,
        error: "Slug veya yönetici e-posta adresi zaten kullanımda.",
      };
    }
    console.error("[createTenantAction]", err);
    return { ok: false, error: "İşletme oluşturulurken bir hata oluştu." };
  }
}

// ---------------------------------------------------------------------------
// 2. Tenant Profile Update
// ---------------------------------------------------------------------------

export async function updateTenantAction(
  tenantId: string,
  raw: UpdateTenantInfoInput
): Promise<ActionResult> {
  const auth = await assertSuperAdminSession();
  if (!auth.ok) return auth;

  const parsed = updateTenantInfoSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: getFirstZodError(parsed.error) };
  }
  const input = parsed.data;

  const existing = await db.tenant.findUnique({ where: { id: tenantId } });
  if (!existing) {
    return { ok: false, error: "İşletme bulunamadı." };
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.tenant.update({
        where: { id: tenantId },
        data: {
          name: input.name,
          slug: input.slug,
          businessType: input.businessType,
          phone: input.phone,
          email: input.email,
          address: input.address,
          timezone: input.timezone,
          currency: input.currency,
          bookingSiteUrl: input.bookingSiteUrl,
          allowedOrigins: input.allowedOrigins,
        },
      });

      await logActivity(
        {
          tenantId,
          actorId: auth.user.id,
          actorName: auth.user.fullName,
          actorRole: "SUPER_ADMIN",
          action: "tenant_updated",
          targetType: "tenant",
          targetId: tenantId,
          targetLabel: input.name,
          description: "İşletme profil bilgileri güncellendi.",
          metadata: {
            previousName: existing.name,
            name: input.name,
            slug: input.slug,
            businessType: input.businessType,
          },
        },
        tx
      );
    });

    void syncFirmByTenantId(tenantId);

    revalidateAdminPaths(tenantId);
    return { ok: true };
  } catch (err) {
    if (isPrismaUniqueError(err)) {
      return { ok: false, error: "Bu slug başka bir işletme tarafından kullanılıyor." };
    }
    console.error("[updateTenantAction]", err);
    return { ok: false, error: "İşletme bilgileri güncellenemedi." };
  }
}

// ---------------------------------------------------------------------------
// 3. Suspend / Reactivate Tenant (Immediate Session Revocation)
// ---------------------------------------------------------------------------

export async function toggleTenantActiveAction(
  tenantId: string,
  isActive: boolean,
  reason?: string
): Promise<ActionResult> {
  const auth = await assertSuperAdminSession();
  if (!auth.ok) return auth;

  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    include: { subscription: true },
  });
  if (!tenant) {
    return { ok: false, error: "İşletme bulunamadı." };
  }

  const cleanReason = reason?.trim() || null;

  try {
    await db.$transaction(async (tx) => {
      await tx.tenant.update({
        where: { id: tenantId },
        data: {
          isActive,
          suspendedReason: isActive ? null : cleanReason,
        },
      });

      if (!isActive && tenant.subscription && tenant.subscription.status !== "SUSPENDED") {
        await tx.tenantSubscription.update({
          where: { id: tenant.subscription.id },
          data: {
            status: "SUSPENDED",
            updatedById: auth.user.id,
          },
        });
      } else if (isActive && tenant.subscription?.status === "SUSPENDED") {
        await tx.tenantSubscription.update({
          where: { id: tenant.subscription.id },
          data: {
            status: "ACTIVE",
            updatedById: auth.user.id,
          },
        });
      }

      await logActivity(
        {
          tenantId,
          actorId: auth.user.id,
          actorName: auth.user.fullName,
          actorRole: "SUPER_ADMIN",
          action: isActive ? "tenant_reactivated" : "tenant_suspended",
          targetType: "tenant",
          targetId: tenantId,
          targetLabel: tenant.name,
          description: isActive
            ? "İşletme yeniden aktifleştirildi."
            : `İşletme askıya alındı${cleanReason ? `: ${cleanReason}` : "."}`,
          metadata: {
            previousIsActive: tenant.isActive,
            isActive,
            suspendedReason: cleanReason,
          },
        },
        tx
      );
    });

    if (!isActive) {
      await revokeTenantSessions(tenantId);
    }

    void syncFirmByTenantId(tenantId);

    revalidateAdminPaths(tenantId);
    return { ok: true };
  } catch (err) {
    console.error("[toggleTenantActiveAction]", err);
    return { ok: false, error: "İşletme durumu güncellenirken bir hata oluştu." };
  }
}

// ---------------------------------------------------------------------------
// 4. Subscription & Module Updates
// ---------------------------------------------------------------------------

export async function updateTenantSubscriptionAction(
  tenantId: string,
  raw: UpdateSubscriptionInput
): Promise<ActionResult> {
  const auth = await assertSuperAdminSession();
  if (!auth.ok) return auth;

  const parsed = updateSubscriptionSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: getFirstZodError(parsed.error) };
  }
  const input = parsed.data;

  const startsAt = dateKeyToUtcDate(input.startsAt);
  const endsAt = dateKeyToUtcDate(input.endsAt);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    return { ok: false, error: "Geçersiz abonelik tarihi." };
  }
  if (endsAt <= startsAt) {
    return { ok: false, error: "Bitiş tarihi başlangıç tarihinden sonra olmalıdır." };
  }

  const [tenant, plan] = await Promise.all([
    db.tenant.findUnique({
      where: { id: tenantId },
      include: { subscription: true },
    }),
    db.subscriptionPlan.findUnique({ where: { id: input.planId } }),
  ]);

  if (!tenant) return { ok: false, error: "İşletme bulunamadı." };
  if (!plan) return { ok: false, error: "Seçilen plan bulunamadı." };

  try {
    await db.$transaction(async (tx) => {
      await tx.tenantSubscription.upsert({
        where: { tenantId },
        create: {
          tenantId,
          planId: plan.id,
          billingCycle: input.billingCycle,
          status: input.status,
          startsAt,
          endsAt,
          autoRenew: input.autoRenew,
          priceAmount: input.priceAmount,
          callModuleEnabled: input.callModuleEnabled,
          publicBookingEnabled: input.publicBookingEnabled,
          analyticsEnabled: input.analyticsEnabled,
          notes: input.notes,
          updatedById: auth.user.id,
        },
        update: {
          planId: plan.id,
          billingCycle: input.billingCycle,
          status: input.status,
          startsAt,
          endsAt,
          autoRenew: input.autoRenew,
          priceAmount: input.priceAmount,
          callModuleEnabled: input.callModuleEnabled,
          publicBookingEnabled: input.publicBookingEnabled,
          analyticsEnabled: input.analyticsEnabled,
          notes: input.notes,
          updatedById: auth.user.id,
        },
      });

      await logActivity(
        {
          tenantId,
          actorId: auth.user.id,
          actorName: auth.user.fullName,
          actorRole: "SUPER_ADMIN",
          action: "subscription_updated",
          targetType: "subscription",
          targetId: tenantId,
          targetLabel: tenant.name,
          description: `Abonelik güncellendi: ${plan.name} (${input.billingCycle === "YEARLY" ? "Yıllık" : "Aylık"}), durum: ${input.status}.`,
          metadata: {
            planCode: plan.code,
            billingCycle: input.billingCycle,
            status: input.status,
            priceAmount: input.priceAmount,
            endsAt: input.endsAt,
            callModuleEnabled: input.callModuleEnabled,
            publicBookingEnabled: input.publicBookingEnabled,
            analyticsEnabled: input.analyticsEnabled,
          },
        },
        tx
      );
    });

    if (input.status === "SUSPENDED") {
      await revokeTenantSessions(tenantId);
    }

    if (input.callModuleEnabled) {
      await ensureDefaultScenario(tenantId);
    }
    void syncFirmByTenantId(tenantId);

    revalidateAdminPaths(tenantId);
    return { ok: true };
  } catch (err) {
    console.error("[updateTenantSubscriptionAction]", err);
    return { ok: false, error: "Abonelik güncellenirken bir hata oluştu." };
  }
}

export async function updateTenantModulesAction(
  tenantId: string,
  raw: UpdateTenantModulesInput
): Promise<ActionResult> {
  const auth = await assertSuperAdminSession();
  if (!auth.ok) return auth;

  const parsed = updateTenantModulesSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: getFirstZodError(parsed.error) };
  }
  const input = parsed.data;

  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    include: { subscription: true },
  });
  if (!tenant || !tenant.subscription) {
    return { ok: false, error: "İşletme veya abonelik kaydı bulunamadı." };
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.tenantSubscription.update({
        where: { tenantId },
        data: {
          callModuleEnabled: input.callModuleEnabled,
          publicBookingEnabled: input.publicBookingEnabled,
          analyticsEnabled: input.analyticsEnabled,
          updatedById: auth.user.id,
        },
      });

      await logActivity(
        {
          tenantId,
          actorId: auth.user.id,
          actorName: auth.user.fullName,
          actorRole: "SUPER_ADMIN",
          action: "subscription_updated",
          targetType: "tenant_modules",
          targetId: tenantId,
          targetLabel: tenant.name,
          description: "İşletme modül izinleri güncellendi.",
          metadata: {
            callModuleEnabled: input.callModuleEnabled,
            publicBookingEnabled: input.publicBookingEnabled,
            analyticsEnabled: input.analyticsEnabled,
          },
        },
        tx
      );
    });

    if (input.callModuleEnabled) {
      await ensureDefaultScenario(tenantId);
    }
    void syncFirmByTenantId(tenantId);

    revalidateAdminPaths(tenantId);
    return { ok: true };
  } catch (err) {
    console.error("[updateTenantModulesAction]", err);
    return { ok: false, error: "Modül ayarları güncellenemedi." };
  }
}

export async function syncTenantToSantralAction(
  tenantId: string
): Promise<ActionResult<{ synced: boolean; message: string }>> {
  const auth = await assertSuperAdminSession();
  if (!auth.ok) return auth;

  const res = await syncFirmByTenantId(tenantId);
  if (res.skipped) {
    return {
      ok: true,
      data: {
        synced: false,
        message: res.error ?? "İşletmenin otomatik arama modülü kapalı.",
      },
    };
  }
  if (!res.synced) {
    return {
      ok: false,
      error: res.error ?? "Santral eşitlemesi başarısız oldu.",
    };
  }
  revalidateAdminPaths(tenantId);
  return {
    ok: true,
    data: {
      synced: true,
      message: "İşletme bilgileri santral ile başarıyla eşitlendi.",
    },
  };
}

// ---------------------------------------------------------------------------
// 5. Tenant User Actions
// ---------------------------------------------------------------------------

export async function toggleTenantUserActiveAction(
  tenantId: string,
  userId: string,
  isActive: boolean
): Promise<ActionResult> {
  const auth = await assertSuperAdminSession();
  if (!auth.ok) return auth;

  const target = await db.user.findFirst({
    where: { id: userId, tenantId, isSuperAdmin: false },
  });
  if (!target) {
    return { ok: false, error: "Kullanıcı bulunamadı." };
  }

  try {
    await db.user.update({
      where: { id: userId },
      data: { isActive },
    });

    if (!isActive) {
      await revokeUserSessions(userId);
    }

    await logActivity({
      tenantId,
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      actorRole: "SUPER_ADMIN",
      action: isActive ? "staff_updated" : "staff_deactivated",
      targetType: "user",
      targetId: userId,
      targetLabel: target.fullName,
      description: isActive
        ? `Kullanıcı aktifleştirildi (${target.email}).`
        : `Kullanıcı pasife alındı ve oturumları sonlandırıldı (${target.email}).`,
    });

    revalidateAdminPaths(tenantId);
    return { ok: true };
  } catch (err) {
    console.error("[toggleTenantUserActiveAction]", err);
    return { ok: false, error: "Kullanıcı durumu güncellenemedi." };
  }
}

export async function resetTenantUserPasswordAction(
  tenantId: string,
  userId: string,
  newPassword: string
): Promise<ActionResult> {
  const auth = await assertSuperAdminSession();
  if (!auth.ok) return auth;

  const parsed = resetTenantUserPasswordSchema.safeParse({ newPassword });
  if (!parsed.success) {
    return { ok: false, error: getFirstZodError(parsed.error) };
  }

  const target = await db.user.findFirst({
    where: { id: userId, tenantId, isSuperAdmin: false },
  });
  if (!target) {
    return { ok: false, error: "Kullanıcı bulunamadı." };
  }

  try {
    const passwordHash = await hashPassword(parsed.data.newPassword);
    await db.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    await revokeUserSessions(userId);

    await logActivity({
      tenantId,
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      actorRole: "SUPER_ADMIN",
      action: "staff_password_reset",
      targetType: "user",
      targetId: userId,
      targetLabel: target.fullName,
      description: `Süper Admin tarafından kullanıcı şifresi sıfırlandı (${target.email}).`,
    });

    revalidateAdminPaths(tenantId);
    return { ok: true };
  } catch (err) {
    console.error("[resetTenantUserPasswordAction]", err);
    return { ok: false, error: "Şifre sıfırlanırken bir hata oluştu." };
  }
}

// ---------------------------------------------------------------------------
// 6. Invoices / Billing Ledger
// ---------------------------------------------------------------------------

export async function createInvoiceAction(
  raw: CreateInvoiceInput
): Promise<ActionResult<{ invoiceId: string }>> {
  const auth = await assertSuperAdminSession();
  if (!auth.ok) return auth;

  const parsed = createInvoiceSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: getFirstZodError(parsed.error) };
  }
  const input = parsed.data;

  const periodStart = dateKeyToUtcDate(input.periodStart);
  const periodEnd = dateKeyToUtcDate(input.periodEnd);
  if (Number.isNaN(periodStart.getTime()) || Number.isNaN(periodEnd.getTime())) {
    return { ok: false, error: "Geçersiz fatura dönemi." };
  }
  if (periodEnd <= periodStart) {
    return { ok: false, error: "Dönem bitiş tarihi başlangıçtan sonra olmalıdır." };
  }

  const tenant = await db.tenant.findUnique({
    where: { id: input.tenantId },
    include: { subscription: true },
  });
  if (!tenant || !tenant.subscription) {
    return { ok: false, error: "İşletme veya abonelik kaydı bulunamadı." };
  }

  try {
    const invoice = await db.$transaction(async (tx) => {
      const created = await tx.subscriptionInvoice.create({
        data: {
          tenantId: tenant.id,
          subscriptionId: tenant.subscription!.id,
          planName: input.planName,
          billingCycle: input.billingCycle,
          amount: input.amount,
          currency: input.currency,
          periodStart,
          periodEnd,
          status: input.status,
          paymentMethod: input.paymentMethod,
          notes: input.notes,
          paidAt: input.status === "PAID" ? new Date() : null,
        },
      });

      await logActivity(
        {
          tenantId: tenant.id,
          actorId: auth.user.id,
          actorName: auth.user.fullName,
          actorRole: "SUPER_ADMIN",
          action: "invoice_created",
          targetType: "invoice",
          targetId: created.id,
          targetLabel: `${tenant.name} — ${input.amount} ${input.currency}`,
          description: `Manuel fatura oluşturuldu (${input.status}).`,
          metadata: {
            amount: input.amount,
            currency: input.currency,
            billingCycle: input.billingCycle,
            status: input.status,
          },
        },
        tx
      );

      return created;
    });

    revalidateAdminPaths(tenant.id);
    return { ok: true, data: { invoiceId: invoice.id } };
  } catch (err) {
    console.error("[createInvoiceAction]", err);
    return { ok: false, error: "Fatura oluşturulamadı." };
  }
}

export async function updateInvoiceStatusAction(
  invoiceId: string,
  status: InvoiceStatus,
  paymentMethod?: string,
  notes?: string
): Promise<ActionResult> {
  const auth = await assertSuperAdminSession();
  if (!auth.ok) return auth;

  const parsed = updateInvoiceStatusSchema.safeParse({
    status,
    paymentMethod,
    notes,
  });
  if (!parsed.success) {
    return { ok: false, error: getFirstZodError(parsed.error) };
  }

  const existing = await db.subscriptionInvoice.findUnique({
    where: { id: invoiceId },
    include: { tenant: { select: { name: true } } },
  });
  if (!existing) {
    return { ok: false, error: "Fatura bulunamadı." };
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.subscriptionInvoice.update({
        where: { id: invoiceId },
        data: {
          status: parsed.data.status,
          paidAt:
            parsed.data.status === "PAID"
              ? existing.paidAt ?? new Date()
              : parsed.data.status === "REFUNDED"
                ? existing.paidAt
                : null,
          ...(parsed.data.paymentMethod !== undefined
            ? { paymentMethod: parsed.data.paymentMethod }
            : {}),
          ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
        },
      });

      await logActivity(
        {
          tenantId: existing.tenantId,
          actorId: auth.user.id,
          actorName: auth.user.fullName,
          actorRole: "SUPER_ADMIN",
          action: "invoice_updated",
          targetType: "invoice",
          targetId: invoiceId,
          targetLabel: `${existing.tenant.name} — ${existing.amount} ${existing.currency}`,
          description: `Fatura durumu güncellendi: ${existing.status} → ${parsed.data.status}.`,
          metadata: {
            previousStatus: existing.status,
            status: parsed.data.status,
          },
        },
        tx
      );
    });

    revalidateAdminPaths(existing.tenantId);
    return { ok: true };
  } catch (err) {
    console.error("[updateInvoiceStatusAction]", err);
    return { ok: false, error: "Fatura durumu güncellenemedi." };
  }
}

// ---------------------------------------------------------------------------
// 7. Subscription Plans CRUD
// ---------------------------------------------------------------------------

export async function createPlanAction(
  raw: PlanInput
): Promise<ActionResult<{ planId: string }>> {
  const auth = await assertSuperAdminSession();
  if (!auth.ok) return auth;

  const parsed = planSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: getFirstZodError(parsed.error) };
  }
  const input = parsed.data;

  try {
    const plan = await db.subscriptionPlan.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        monthlyPrice: input.monthlyPrice,
        yearlyPrice: input.yearlyPrice,
        maxStaff: input.maxStaff,
        maxMonthlyAppointments: input.maxMonthlyAppointments,
        includesCallModule: input.includesCallModule,
        includesPublicBooking: input.includesPublicBooking,
        includesAnalytics: input.includesAnalytics,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      },
    });

    await logActivity({
      tenantId: null,
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      actorRole: "SUPER_ADMIN",
      action: "plan_updated",
      targetType: "plan",
      targetId: plan.id,
      targetLabel: plan.name,
      description: `Yeni abonelik planı oluşturuldu (${plan.code}).`,
      metadata: {
        code: plan.code,
        monthlyPrice: plan.monthlyPrice,
        yearlyPrice: plan.yearlyPrice,
      },
    });

    revalidateAdminPaths();
    return { ok: true, data: { planId: plan.id } };
  } catch (err) {
    if (isPrismaUniqueError(err)) {
      return { ok: false, error: "Bu plan kodu zaten kullanılıyor." };
    }
    console.error("[createPlanAction]", err);
    return { ok: false, error: "Plan oluşturulamadı." };
  }
}

export async function updatePlanAction(
  planId: string,
  raw: PlanInput
): Promise<ActionResult> {
  const auth = await assertSuperAdminSession();
  if (!auth.ok) return auth;

  const parsed = planSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: getFirstZodError(parsed.error) };
  }
  const input = parsed.data;

  const existing = await db.subscriptionPlan.findUnique({
    where: { id: planId },
  });
  if (!existing) {
    return { ok: false, error: "Plan bulunamadı." };
  }

  try {
    await db.subscriptionPlan.update({
      where: { id: planId },
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        monthlyPrice: input.monthlyPrice,
        yearlyPrice: input.yearlyPrice,
        maxStaff: input.maxStaff,
        maxMonthlyAppointments: input.maxMonthlyAppointments,
        includesCallModule: input.includesCallModule,
        includesPublicBooking: input.includesPublicBooking,
        includesAnalytics: input.includesAnalytics,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      },
    });

    await logActivity({
      tenantId: null,
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      actorRole: "SUPER_ADMIN",
      action: "plan_updated",
      targetType: "plan",
      targetId: planId,
      targetLabel: input.name,
      description: `Abonelik planı güncellendi (${input.code}).`,
      metadata: {
        code: input.code,
        monthlyPrice: input.monthlyPrice,
        yearlyPrice: input.yearlyPrice,
      },
    });

    revalidateAdminPaths();
    return { ok: true };
  } catch (err) {
    if (isPrismaUniqueError(err)) {
      return { ok: false, error: "Bu plan kodu başka bir planda kullanılıyor." };
    }
    console.error("[updatePlanAction]", err);
    return { ok: false, error: "Plan güncellenemedi." };
  }
}

export async function togglePlanActiveAction(
  planId: string,
  isActive: boolean
): Promise<ActionResult> {
  const auth = await assertSuperAdminSession();
  if (!auth.ok) return auth;

  const plan = await db.subscriptionPlan.findUnique({ where: { id: planId } });
  if (!plan) return { ok: false, error: "Plan bulunamadı." };

  try {
    await db.subscriptionPlan.update({
      where: { id: planId },
      data: { isActive },
    });

    await logActivity({
      tenantId: null,
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      actorRole: "SUPER_ADMIN",
      action: "plan_updated",
      targetType: "plan",
      targetId: planId,
      targetLabel: plan.name,
      description: isActive ? "Plan aktifleştirildi." : "Plan pasife alındı.",
    });

    revalidateAdminPaths();
    return { ok: true };
  } catch (err) {
    console.error("[togglePlanActiveAction]", err);
    return { ok: false, error: "Plan durumu güncellenemedi." };
  }
}

export async function deletePlanAction(planId: string): Promise<ActionResult> {
  const auth = await assertSuperAdminSession();
  if (!auth.ok) return auth;

  const plan = await db.subscriptionPlan.findUnique({
    where: { id: planId },
    include: { _count: { select: { subscriptions: true } } },
  });
  if (!plan) return { ok: false, error: "Plan bulunamadı." };

  if (plan._count.subscriptions > 0) {
    return {
      ok: false,
      error: `Bu plana bağlı ${plan._count.subscriptions} işletme aboneliği bulunduğu için silinemez. Bunun yerine planı pasife alabilirsiniz.`,
    };
  }

  try {
    await db.subscriptionPlan.delete({ where: { id: planId } });

    await logActivity({
      tenantId: null,
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      actorRole: "SUPER_ADMIN",
      action: "plan_updated",
      targetType: "plan",
      targetId: planId,
      targetLabel: plan.name,
      description: `Abonelik planı silindi (${plan.code}).`,
    });

    revalidateAdminPaths();
    return { ok: true };
  } catch (err) {
    console.error("[deletePlanAction]", err);
    return { ok: false, error: "Plan silinirken bir hata oluştu." };
  }
}

// ---------------------------------------------------------------------------
// 8. System Health: Manual Auto-Complete Trigger
// ---------------------------------------------------------------------------

export async function triggerAutoCompleteNowAction(): Promise<
  ActionResult<{ completedGroups: number; tenantsProcessed: number }>
> {
  const auth = await assertSuperAdminSession();
  if (!auth.ok) return auth;

  try {
    const result = await runAutoCompleteAllTenants();
    await logActivity({
      tenantId: null,
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      actorRole: "SUPER_ADMIN",
      action: "appointment_auto_completed",
      targetType: "system",
      targetId: "auto-complete",
      targetLabel: "Otomatik Tamamlama",
      description: `Manuel tetikleme tamamlandı: ${result.tenantsProcessed} işletme tarandı, ${result.completedGroups} randevu grubu tamamlandı.`,
      metadata: {
        completedGroups: result.completedGroups,
        tenantsProcessed: result.tenantsProcessed,
      },
    });
    revalidateAdminPaths();
    return { ok: true, data: result };
  } catch (err) {
    console.error("[triggerAutoCompleteNowAction]", err);
    return { ok: false, error: "Otomatik tamamlama çalıştırılırken hata oluştu." };
  }
}
