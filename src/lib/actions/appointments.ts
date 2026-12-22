"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { logActivity } from "@/lib/audit";
import { assertPermission } from "@/lib/auth/guards";
import { getSessionUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { normalizePhone } from "@/lib/phone";
import {
  appointmentStatusSchema,
  createAppointmentSchema,
  markWhatsappSentSchema,
  newCustomerAppointmentSchema,
  rescheduleAppointmentSchema,
  type AppointmentStatusInput,
  type CreateAppointmentInput,
  type MarkWhatsappSentInput,
  type NewCustomerAppointmentInput,
  type RescheduleAppointmentInput,
} from "@/lib/schemas/appointment";
import {
  reserveAppointmentGroup,
  type PreservedLegSnapshot,
} from "@/lib/scheduling/booking-engine";
import { recomputeCustomerStats } from "@/lib/scheduling/customer-stats";
import {
  getDayKeyFromDateKey,
  getTodayDateKey,
  isRangeWithinWorkingHours,
  normalizeWorkingHours,
  DEFAULT_WORKING_HOURS,
} from "@/lib/scheduling/working-hours";
import {
  countPendingAppointmentGroups,
  parseServicesSnapshot,
} from "@/features/appointments/lib/queries";
import { summarizeServiceNames } from "@/lib/utils";
import {
  scheduleAppointmentGroupById,
  type ScheduleResult,
} from "@/lib/santral/appointment-calls";

interface ActionResult {
  ok: boolean;
  error?: string;
  groupId?: string;
  pendingCount?: number;
  whatsappSentCount?: number;
  whatsappSentAt?: string;
  callSchedule?: ScheduleResult | null;
}

async function getTenantUserForAction() {
  const user = await getSessionUser();
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return null;
  }
  return user as typeof user & {
    tenantId: string;
    tenant: NonNullable<typeof user.tenant>;
  };
}

function getStaffScopeId(user: NonNullable<Awaited<ReturnType<typeof getTenantUserForAction>>>) {
  return hasPermission(user, "appointments_view_all") ? null : user.id;
}

function canRevertCompleted(
  user: NonNullable<Awaited<ReturnType<typeof getTenantUserForAction>>>
): boolean {
  return user.role === "ADMIN" || user.role === "MANAGER";
}

function revalidateAppointmentViews() {
  revalidatePath("/appointments");
  revalidatePath("/");
  revalidatePath("/customers");
}

export async function createAppointment(
  input: CreateAppointmentInput
): Promise<ActionResult> {
  const user = await getTenantUserForAction();
  const perm = assertPermission(user, "appointments_create");
  if (!perm.ok || !user) {
    return { ok: false, error: perm.ok ? "Oturum bulunamadı." : perm.error };
  }

  const parsed = createAppointmentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Geçersiz randevu bilgileri.",
    };
  }

  const { customerId, steps, date, startTime, notes, callScenarioId } = parsed.data;

  // Enforce own-staff scoping if user cannot view all calendars
  if (!hasPermission(user, "appointments_view_all")) {
    const hasForeignStaff = steps.some((s) => s.staffId !== user.id);
    if (hasForeignStaff) {
      return {
        ok: false,
        error: "Yalnızca kendi adınıza randevu oluşturabilirsiniz.",
      };
    }
  }

  const todayKey = getTodayDateKey(user.tenant.timezone);
  if (date < todayKey) {
    return {
      ok: false,
      error: "Geçmiş bir tarihe yeni randevu oluşturulamaz.",
    };
  }

  try {
    const txResult = await db.$transaction(async (tx) => {
      const customer = await tx.customer.findFirst({
        where: { id: customerId, tenantId: user.tenantId },
        select: { id: true, fullName: true, phoneRaw: true, phoneNormalized: true },
      });
      if (!customer) {
        return { ok: false as const, error: "Seçilen müşteri bulunamadı." };
      }

      const reserved = await reserveAppointmentGroup(tx, {
        tenantId: user.tenantId,
        steps,
        date,
        startTime,
        customerId: customer.id,
        customerName: customer.fullName,
        customerPhone: customer.phoneRaw || customer.phoneNormalized,
        notes,
        source: "CRM",
        createdById: user.id,
      });

      if (!reserved.ok) {
        return { ok: false as const, error: reserved.error };
      }

      if (callScenarioId && user.tenant.callModuleEnabled) {
        const scenarioRow = await tx.callScenario.findFirst({
          where: { id: BigInt(callScenarioId), firmId: user.tenantId },
          select: { id: true },
        });
        if (scenarioRow) {
          await tx.appointmentGroup.update({
            where: { id: reserved.groupId },
            data: { callScenarioId: scenarioRow.id },
          });
        }
      }

      const allServices = reserved.legs.flatMap((l) => l.services);
      await logActivity(
        {
          tenantId: user.tenantId,
          actorId: user.id,
          actorName: user.fullName,
          actorRole: user.role,
          action: "appointment_created",
          targetType: "appointment_group",
          targetId: reserved.groupId,
          targetLabel: customer.fullName,
          description: `${customer.fullName} için ${date} ${startTime} randevusu oluşturuldu (${summarizeServiceNames(allServices)}).`,
          metadata: {
            date,
            startTime,
            legCount: reserved.legs.length,
            source: "CRM",
          },
        },
        tx
      );

      return { ok: true as const, groupId: reserved.groupId };
    });

    if (!txResult.ok) {
      return { ok: false, error: txResult.error };
    }

    const callSchedule = user.tenant.callModuleEnabled
      ? await scheduleAppointmentGroupById(user.tenantId, txResult.groupId)
      : null;

    const pendingCount = await countPendingAppointmentGroups(
      user.tenantId,
      getStaffScopeId(user)
    );
    revalidateAppointmentViews();
    return { ok: true, groupId: txResult.groupId, pendingCount, callSchedule };
  } catch (err) {
    console.error("[createAppointment]", err);
    return { ok: false, error: "Randevu oluşturulurken bir hata oluştu." };
  }
}

export async function createCustomerAndAppointment(
  input: NewCustomerAppointmentInput
): Promise<ActionResult> {
  const user = await getTenantUserForAction();
  const perm = assertPermission(user, "appointments_create");
  if (!perm.ok || !user) {
    return { ok: false, error: perm.ok ? "Oturum bulunamadı." : perm.error };
  }

  const parsed = newCustomerAppointmentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Geçersiz bilgiler.",
    };
  }

  const { fullName, phone, email, steps, date, startTime, notes, callScenarioId } =
    parsed.data;

  if (!hasPermission(user, "appointments_view_all")) {
    const hasForeignStaff = steps.some((s) => s.staffId !== user.id);
    if (hasForeignStaff) {
      return {
        ok: false,
        error: "Yalnızca kendi adınıza randevu oluşturabilirsiniz.",
      };
    }
  }

  const todayKey = getTodayDateKey(user.tenant.timezone);
  if (date < todayKey) {
    return {
      ok: false,
      error: "Geçmiş bir tarihe yeni randevu oluşturulamaz.",
    };
  }

  const phoneNormalized = normalizePhone(phone);
  if (!phoneNormalized) {
    return { ok: false, error: "Geçerli bir telefon numarası giriniz." };
  }

  try {
    // Everything executes inside ONE transaction so a rejected slot NEVER creates an orphan customer!
    const txResult = await db.$transaction(async (tx) => {
      let customer = await tx.customer.findUnique({
        where: {
          tenantId_phoneNormalized: {
            tenantId: user.tenantId,
            phoneNormalized,
          },
        },
        select: { id: true, fullName: true, phoneRaw: true, isArchived: true },
      });

      let customerWasCreated = false;
      if (!customer) {
        customer = await tx.customer.create({
          data: {
            tenantId: user.tenantId,
            fullName: fullName.trim(),
            phoneRaw: phone.trim(),
            phoneNormalized,
            email: email?.trim() ?? "",
            createdBy: user.fullName,
          },
          select: { id: true, fullName: true, phoneRaw: true, isArchived: true },
        });
        customerWasCreated = true;
      }

      const reserved = await reserveAppointmentGroup(tx, {
        tenantId: user.tenantId,
        steps,
        date,
        startTime,
        customerId: customer.id,
        customerName: customer.fullName,
        customerPhone: customer.phoneRaw,
        notes,
        source: "CRM",
        createdById: user.id,
      });

      if (!reserved.ok) {
        throw new Error(`__RESERVE_REJECTED__:${reserved.error}`);
      }

      if (callScenarioId && user.tenant.callModuleEnabled) {
        const scenarioRow = await tx.callScenario.findFirst({
          where: { id: BigInt(callScenarioId), firmId: user.tenantId },
          select: { id: true },
        });
        if (scenarioRow) {
          await tx.appointmentGroup.update({
            where: { id: reserved.groupId },
            data: { callScenarioId: scenarioRow.id },
          });
        }
      }

      if (customerWasCreated) {
        await logActivity(
          {
            tenantId: user.tenantId,
            actorId: user.id,
            actorName: user.fullName,
            actorRole: user.role,
            action: "customer_created",
            targetType: "customer",
            targetId: customer.id,
            targetLabel: customer.fullName,
            description: `Randevu oluşturma sırasında yeni müşteri eklendi: ${customer.fullName}.`,
          },
          tx
        );
      }

      const allServices = reserved.legs.flatMap((l) => l.services);
      await logActivity(
        {
          tenantId: user.tenantId,
          actorId: user.id,
          actorName: user.fullName,
          actorRole: user.role,
          action: "appointment_created",
          targetType: "appointment_group",
          targetId: reserved.groupId,
          targetLabel: customer.fullName,
          description: `${customer.fullName} için ${date} ${startTime} randevusu oluşturuldu (${summarizeServiceNames(allServices)}).`,
          metadata: {
            date,
            startTime,
            legCount: reserved.legs.length,
            customerWasCreated,
            source: "CRM",
          },
        },
        tx
      );

      return { ok: true as const, groupId: reserved.groupId };
    });

    const callSchedule = user.tenant.callModuleEnabled
      ? await scheduleAppointmentGroupById(user.tenantId, txResult.groupId)
      : null;
    const pendingCount = await countPendingAppointmentGroups(
      user.tenantId,
      getStaffScopeId(user)
    );
    revalidateAppointmentViews();
    return { ok: true, groupId: txResult.groupId, pendingCount, callSchedule };
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("__RESERVE_REJECTED__:")) {
      return {
        ok: false,
        error: err.message.replace("__RESERVE_REJECTED__:", ""),
      };
    }
    console.error("[createCustomerAndAppointment]", err);
    return { ok: false, error: "Randevu oluşturulurken bir hata oluştu." };
  }
}

export async function updateAppointmentGroupStatus(
  input: AppointmentStatusInput
): Promise<ActionResult> {
  const user = await getTenantUserForAction();
  if (!user) {
    return { ok: false, error: "Oturum açmanız gerekiyor." };
  }

  const parsed = appointmentStatusSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Geçersiz durum bilgisi.",
    };
  }

  const { groupId, status, confirmationMethod, cancelledReason, paymentMethod } =
    parsed.data;

  // Permission check based on target status
  if (status === "CONFIRMED") {
    const allowed =
      hasPermission(user, "appointments_confirm") ||
      hasPermission(user, "appointments_edit");
    if (!allowed) {
      return { ok: false, error: "Randevu onaylama yetkiniz bulunmuyor." };
    }
  } else if (status === "COMPLETED") {
    const allowed =
      hasPermission(user, "appointments_confirm") ||
      hasPermission(user, "appointments_edit");
    if (!allowed) {
      return { ok: false, error: "Randevu tamamlama yetkiniz bulunmuyor." };
    }
  } else if (status === "CANCELLED" || status === "NO_SHOW") {
    const allowed =
      hasPermission(user, "appointments_cancel") ||
      hasPermission(user, "appointments_confirm");
    if (!allowed) {
      return { ok: false, error: "Bu işlem için yetkiniz bulunmuyor." };
    }
  }

  try {
    const txResult = await db.$transaction(async (tx) => {
      const group = await tx.appointmentGroup.findFirst({
        where: { id: groupId, tenantId: user.tenantId },
        include: {
          appointments: { orderBy: { legIndex: "asc" } },
          transaction: { select: { id: true } },
        },
      });

      if (!group || group.appointments.length === 0) {
        return { ok: false as const, error: "Randevu bulunamadı." };
      }

      if (!hasPermission(user, "appointments_view_all")) {
        const isAssigned = group.appointments.some((a) => a.staffId === user.id);
        if (!isAssigned) {
          return {
            ok: false as const,
            error: "Bu randevu üzerinde işlem yapma yetkiniz yok.",
          };
        }
      }

      const previousStatus = group.appointments[0].status;
      if (previousStatus === "RESCHEDULED") {
        return {
          ok: false as const,
          error: "Ertelenmiş randevuların durumu değiştirilemez.",
        };
      }

      if (previousStatus === "COMPLETED" && status !== "COMPLETED") {
        if (!canRevertCompleted(user)) {
          return {
            ok: false as const,
            error: "Tamamlanmış randevuyu geri alma yetkisi yalnızca yöneticilere aittir.",
          };
        }
      }

      const now = new Date();
      const firstLeg = group.appointments[0];

      if (status === "CONFIRMED") {
        await tx.appointment.updateMany({
          where: { groupId, tenantId: user.tenantId },
          data: {
            status: "CONFIRMED",
            confirmedAt: now,
            confirmedById: user.id,
            confirmationMethod: confirmationMethod ?? "MANUAL_CRM",
            cancelledReason: null,
            autoCompletedAt: null,
          },
        });
        if (group.transaction) {
          await tx.transaction.delete({ where: { id: group.transaction.id } });
        }
        await recomputeCustomerStats(tx, user.tenantId, group.customerId);
        await logActivity(
          {
            tenantId: user.tenantId,
            actorId: user.id,
            actorName: user.fullName,
            actorRole: user.role,
            action: "appointment_confirmed",
            targetType: "appointment_group",
            targetId: groupId,
            targetLabel: firstLeg.customerName,
            description: `${firstLeg.customerName} (${group.date} ${firstLeg.startTime}) randevusu onaylandı.`,
            metadata: { confirmationMethod: confirmationMethod ?? "MANUAL_CRM" },
          },
          tx
        );
      } else if (status === "COMPLETED") {
        await tx.appointment.updateMany({
          where: { groupId, tenantId: user.tenantId },
          data: {
            status: "COMPLETED",
            cancelledReason: null,
          },
        });

        const allServices = group.appointments.flatMap((leg) =>
          parseServicesSnapshot(leg.servicesSnapshot)
        );
        const totalAmount = group.appointments.reduce(
          (sum, leg) => sum + Number(leg.price),
          0
        );

        if (!group.transaction) {
          const shareMap = new Map<
            string,
            { staffId: string; staffName: string; amount: number; serviceCount: number }
          >();
          for (const leg of group.appointments) {
            const legServices = parseServicesSnapshot(leg.servicesSnapshot);
            const prev = shareMap.get(leg.staffId) ?? {
              staffId: leg.staffId,
              staffName: leg.staffName,
              amount: 0,
              serviceCount: 0,
            };
            prev.amount += Number(leg.price);
            prev.serviceCount += Math.max(1, legServices.length);
            shareMap.set(leg.staffId, prev);
          }

          await tx.transaction.create({
            data: {
              tenantId: user.tenantId,
              customerId: group.customerId,
              groupId,
              date: group.date,
              servicesSnapshot: allServices as unknown as Prisma.InputJsonValue,
              totalAmount,
              paymentMethod: paymentMethod ?? "CASH",
              createdById: user.id,
              staffShares: {
                create: [...shareMap.values()].map((share) => ({
                  tenantId: user.tenantId,
                  staffId: share.staffId,
                  staffName: share.staffName,
                  amount: share.amount,
                  serviceCount: share.serviceCount,
                })),
              },
            },
          });
        } else if (paymentMethod) {
          await tx.transaction.update({
            where: { id: group.transaction.id },
            data: { paymentMethod },
          });
        }

        await tx.notification.updateMany({
          where: {
            tenantId: user.tenantId,
            groupId,
            type: "AUTO_COMPLETED",
            status: "UNREAD",
          },
          data: {
            status: "ACKNOWLEDGED",
            resolvedById: user.id,
            resolvedAt: now,
          },
        });

        await recomputeCustomerStats(tx, user.tenantId, group.customerId);
        await logActivity(
          {
            tenantId: user.tenantId,
            actorId: user.id,
            actorName: user.fullName,
            actorRole: user.role,
            action: "appointment_completed",
            targetType: "appointment_group",
            targetId: groupId,
            targetLabel: firstLeg.customerName,
            description: `${firstLeg.customerName} (${group.date} ${firstLeg.startTime}) randevusu tamamlandı.`,
            metadata: { totalAmount, paymentMethod: paymentMethod ?? "CASH" },
          },
          tx
        );
      } else {
        // CANCELLED or NO_SHOW
        await tx.appointment.updateMany({
          where: { groupId, tenantId: user.tenantId },
          data: {
            status,
            cancelledReason:
              status === "CANCELLED"
                ? cancelledReason?.trim() || "İptal edildi"
                : null,
            autoCompletedAt: null,
          },
        });

        if (group.transaction) {
          await tx.transaction.delete({ where: { id: group.transaction.id } });
        }

        await tx.notification.updateMany({
          where: {
            tenantId: user.tenantId,
            groupId,
            type: "AUTO_COMPLETED",
            status: "UNREAD",
          },
          data: {
            status: status === "CANCELLED" ? "RESOLVED_CANCELLED" : "RESOLVED_NO_SHOW",
            resolvedById: user.id,
            resolvedAt: now,
          },
        });

        await recomputeCustomerStats(tx, user.tenantId, group.customerId);
        await logActivity(
          {
            tenantId: user.tenantId,
            actorId: user.id,
            actorName: user.fullName,
            actorRole: user.role,
            action:
              status === "CANCELLED" ? "appointment_cancelled" : "appointment_no_show",
            targetType: "appointment_group",
            targetId: groupId,
            targetLabel: firstLeg.customerName,
            description:
              status === "CANCELLED"
                ? `${firstLeg.customerName} (${group.date} ${firstLeg.startTime}) randevusu iptal edildi.${cancelledReason ? ` Sebep: ${cancelledReason}` : ""}`
                : `${firstLeg.customerName} (${group.date} ${firstLeg.startTime}) randevusuna gelmedi olarak işaretlendi.`,
            metadata: { previousStatus, cancelledReason: cancelledReason ?? null },
          },
          tx
        );
      }

      return { ok: true as const };
    });

    if (!txResult.ok) {
      return { ok: false, error: txResult.error };
    }

    if (user.tenant.callModuleEnabled) {
      await scheduleAppointmentGroupById(user.tenantId, groupId);
    }

    const pendingCount = await countPendingAppointmentGroups(
      user.tenantId,
      getStaffScopeId(user)
    );
    revalidateAppointmentViews();
    return { ok: true, groupId, pendingCount };
  } catch (err) {
    console.error("[updateAppointmentGroupStatus]", err);
    return { ok: false, error: "Durum güncellenirken bir hata oluştu." };
  }
}

export async function revertCompletedAppointmentGroup(
  groupId: string
): Promise<ActionResult> {
  const user = await getTenantUserForAction();
  if (!user) {
    return { ok: false, error: "Oturum açmanız gerekiyor." };
  }
  if (!canRevertCompleted(user)) {
    return {
      ok: false,
      error: "Tamamlanmış randevuyu geri alma yetkisi yalnızca yöneticilere aittir.",
    };
  }
  if (!groupId?.trim()) {
    return { ok: false, error: "Geçersiz randevu grubu." };
  }

  try {
    const txResult = await db.$transaction(async (tx) => {
      const group = await tx.appointmentGroup.findFirst({
        where: { id: groupId, tenantId: user.tenantId },
        include: {
          appointments: { orderBy: { legIndex: "asc" } },
          transaction: { select: { id: true } },
        },
      });
      if (!group || group.appointments.length === 0) {
        return { ok: false as const, error: "Randevu bulunamadı." };
      }
      if (group.appointments[0].status !== "COMPLETED") {
        return {
          ok: false as const,
          error: "Yalnızca tamamlanmış randevular geri alınabilir.",
        };
      }

      await tx.appointment.updateMany({
        where: { groupId, tenantId: user.tenantId },
        data: {
          status: "CONFIRMED",
          autoCompletedAt: null,
        },
      });

      if (group.transaction) {
        await tx.transaction.delete({ where: { id: group.transaction.id } });
      }

      await recomputeCustomerStats(tx, user.tenantId, group.customerId);
      const firstLeg = group.appointments[0];
      await logActivity(
        {
          tenantId: user.tenantId,
          actorId: user.id,
          actorName: user.fullName,
          actorRole: user.role,
          action: "notification_reverted",
          targetType: "appointment_group",
          targetId: groupId,
          targetLabel: firstLeg.customerName,
          description: `${firstLeg.customerName} (${group.date} ${firstLeg.startTime}) tamamlandı işareti geri alındı.`,
        },
        tx
      );

      return { ok: true as const };
    });

    if (!txResult.ok) {
      return { ok: false, error: txResult.error };
    }

    const pendingCount = await countPendingAppointmentGroups(
      user.tenantId,
      getStaffScopeId(user)
    );
    revalidateAppointmentViews();
    return { ok: true, groupId, pendingCount };
  } catch (err) {
    console.error("[revertCompletedAppointmentGroup]", err);
    return { ok: false, error: "Geri alma işlemi başarısız oldu." };
  }
}

export async function markWhatsappSent(
  input: MarkWhatsappSentInput
): Promise<ActionResult> {
  const user = await getTenantUserForAction();
  if (!user) {
    return { ok: false, error: "Oturum açmanız gerekiyor." };
  }

  const allowed =
    hasPermission(user, "appointments_whatsapp") ||
    hasPermission(user, "appointments_confirm");
  if (!allowed) {
    return { ok: false, error: "WhatsApp hatırlatma yetkiniz bulunmuyor." };
  }

  const parsed = markWhatsappSentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Geçersiz randevu grubu." };
  }

  const { groupId, templateId } = parsed.data;

  try {
    const now = new Date();
    const updated = await db.$transaction(async (tx) => {
      const legs = await tx.appointment.findMany({
        where: { groupId, tenantId: user.tenantId },
        orderBy: { legIndex: "asc" },
      });
      if (legs.length === 0) {
        return { ok: false as const, error: "Randevu bulunamadı." };
      }

      if (!hasPermission(user, "appointments_view_all")) {
        const isAssigned = legs.some((l) => l.staffId === user.id);
        if (!isAssigned) {
          return { ok: false as const, error: "Bu randevuya erişim yetkiniz yok." };
        }
      }

      // Keeps status untouched (Decision A3: stays PENDING until confirmed explicitly!)
      await tx.appointment.updateMany({
        where: { groupId, tenantId: user.tenantId },
        data: {
          whatsappSentAt: now,
          whatsappSentById: user.id,
          whatsappSentCount: { increment: 1 },
        },
      });

      const nextCount = Math.max(...legs.map((l) => l.whatsappSentCount)) + 1;
      await logActivity(
        {
          tenantId: user.tenantId,
          actorId: user.id,
          actorName: user.fullName,
          actorRole: user.role,
          action: "appointment_whatsapp_sent",
          targetType: "appointment_group",
          targetId: groupId,
          targetLabel: legs[0].customerName,
          description: `${legs[0].customerName} (${legs[0].date} ${legs[0].startTime}) için WhatsApp teyit mesajı gönderildi (${nextCount}. kez).`,
          metadata: { templateId: templateId ?? null, whatsappSentCount: nextCount },
        },
        tx
      );

      return { ok: true as const, count: nextCount };
    });

    if (!updated.ok) {
      return { ok: false, error: updated.error };
    }

    revalidateAppointmentViews();
    return {
      ok: true,
      groupId,
      whatsappSentCount: updated.count,
      whatsappSentAt: now.toISOString(),
    };
  } catch (err) {
    console.error("[markWhatsappSent]", err);
    return { ok: false, error: "WhatsApp gönderim kaydı güncellenemedi." };
  }
}

export async function rescheduleAppointmentGroup(
  input: RescheduleAppointmentInput
): Promise<ActionResult> {
  const user = await getTenantUserForAction();
  const perm = assertPermission(user, "appointments_edit");
  if (!perm.ok || !user) {
    return { ok: false, error: perm.ok ? "Oturum bulunamadı." : perm.error };
  }

  const parsed = rescheduleAppointmentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Geçersiz erteleme bilgileri.",
    };
  }

  const { groupId, newDate, newStartTime, newStaffId, preserveSnapshots, notes } =
    parsed.data;

  const todayKey = getTodayDateKey(user.tenant.timezone);
  if (newDate < todayKey) {
    return {
      ok: false,
      error: "Randevu geçmiş bir tarihe ertelenemez.",
    };
  }

  try {
    const txResult = await db.$transaction(async (tx) => {
      const oldGroup = await tx.appointmentGroup.findFirst({
        where: { id: groupId, tenantId: user.tenantId },
        include: {
          appointments: { orderBy: { legIndex: "asc" } },
        },
      });

      if (!oldGroup || oldGroup.appointments.length === 0) {
        return { ok: false as const, error: "Ertelenecek randevu bulunamadı." };
      }

      if (!hasPermission(user, "appointments_view_all")) {
        const isAssigned = oldGroup.appointments.some((a) => a.staffId === user.id);
        if (!isAssigned) {
          return { ok: false as const, error: "Bu randevuyu erteleme yetkiniz yok." };
        }
      }

      const oldStatus = oldGroup.appointments[0].status;
      if (
        oldStatus === "COMPLETED" ||
        oldStatus === "CANCELLED" ||
        oldStatus === "NO_SHOW" ||
        oldStatus === "RESCHEDULED"
      ) {
        return {
          ok: false as const,
          error: "Yalnızca bekleyen veya onaylı randevular ertelenebilir.",
        };
      }

      // Check working hours early for crisp error messages
      const settingsRecord = await tx.tenantSettings.findUnique({
        where: { tenantId: user.tenantId },
      });
      const workingHours = settingsRecord
        ? normalizeWorkingHours(settingsRecord.workingHours)
        : DEFAULT_WORKING_HOURS;
      const dayKey = getDayKeyFromDateKey(newDate);
      if (!workingHours[dayKey].isOpen) {
        return {
          ok: false as const,
          error: "İşletme seçilen gün kapalı. Lütfen başka bir tarih seçin.",
        };
      }

      let overrideStaff: { id: string; fullName: string } | null = null;
      if (newStaffId && oldGroup.appointments.length === 1) {
        if (!hasPermission(user, "appointments_view_all") && newStaffId !== user.id) {
          return {
            ok: false as const,
            error: "Randevuyu başka bir uzmana atama yetkiniz yok.",
          };
        }
        const staffRow = await tx.user.findFirst({
          where: {
            id: newStaffId,
            tenantId: user.tenantId,
            isActive: true,
            isBookable: true,
          },
          select: { id: true, fullName: true },
        });
        if (!staffRow) {
          return { ok: false as const, error: "Seçilen uzman bulunamadı veya aktif değil." };
        }
        overrideStaff = staffRow;
      }

      const firstLeg = oldGroup.appointments[0];
      const preservedLegs: PreservedLegSnapshot[] = oldGroup.appointments.map((leg) => ({
        staffId: overrideStaff ? overrideStaff.id : leg.staffId,
        staffName: overrideStaff ? overrideStaff.fullName : leg.staffName,
        services: parseServicesSnapshot(leg.servicesSnapshot),
        rawDurationMinutes: leg.rawDurationMinutes,
        durationMinutes: leg.durationMinutes,
        price: Number(leg.price),
      }));

      // Quick range sanity check before calling reserveAppointmentGroup
      if (
        oldGroup.appointments.length === 1 &&
        !isRangeWithinWorkingHours(
          dayKey,
          newStartTime,
          firstLeg.endTime > newStartTime ? firstLeg.endTime : newStartTime,
          workingHours
        )
      ) {
        // Let reserveAppointmentGroup compute exact end time and give precise error
      }

      const reserved = await reserveAppointmentGroup(tx, {
        tenantId: user.tenantId,
        preserveSnapshots: preserveSnapshots ? preservedLegs : undefined,
        steps: preserveSnapshots
          ? undefined
          : oldGroup.appointments.flatMap((leg) =>
              parseServicesSnapshot(leg.servicesSnapshot).map((s) => ({
                serviceId: s.serviceId,
                staffId: overrideStaff ? overrideStaff.id : leg.staffId,
              }))
            ),
        date: newDate,
        startTime: newStartTime,
        customerId: oldGroup.customerId,
        customerName: firstLeg.customerName,
        customerPhone: firstLeg.customerPhone,
        notes: notes !== undefined ? notes : oldGroup.notes,
        source: oldGroup.source,
        createdById: user.id,
        excludeGroupId: groupId,
        rescheduledFromGroupId: groupId,
      });

      if (!reserved.ok) {
        return { ok: false as const, error: reserved.error };
      }

      if (oldGroup.callScenarioId) {
        await tx.appointmentGroup.update({
          where: { id: reserved.groupId },
          data: { callScenarioId: oldGroup.callScenarioId },
        });
      }

      await tx.appointment.updateMany({
        where: { groupId, tenantId: user.tenantId },
        data: {
          status: "RESCHEDULED",
          cancelledReason: `Yeni tarih: ${newDate} ${newStartTime}`,
        },
      });

      await logActivity(
        {
          tenantId: user.tenantId,
          actorId: user.id,
          actorName: user.fullName,
          actorRole: user.role,
          action: "appointment_rescheduled",
          targetType: "appointment_group",
          targetId: reserved.groupId,
          targetLabel: firstLeg.customerName,
          description: `${firstLeg.customerName} randevusu ${oldGroup.date} ${firstLeg.startTime} → ${newDate} ${newStartTime} olarak ertelendi.`,
          metadata: {
            oldGroupId: groupId,
            oldDate: oldGroup.date,
            oldStartTime: firstLeg.startTime,
            newDate,
            newStartTime,
            legCount: reserved.legs.length,
          },
        },
        tx
      );

      return { ok: true as const, groupId: reserved.groupId };
    });

    if (!txResult.ok) {
      return { ok: false, error: txResult.error };
    }

    let callSchedule: ScheduleResult | null = null;
    if (user.tenant.callModuleEnabled) {
      await scheduleAppointmentGroupById(user.tenantId, groupId);
      callSchedule = await scheduleAppointmentGroupById(
        user.tenantId,
        txResult.groupId
      );
    }

    const pendingCount = await countPendingAppointmentGroups(
      user.tenantId,
      getStaffScopeId(user)
    );
    revalidateAppointmentViews();
    return { ok: true, groupId: txResult.groupId, pendingCount, callSchedule };
  } catch (err) {
    console.error("[rescheduleAppointmentGroup]", err);
    return { ok: false, error: "Randevu ertelenirken bir hata oluştu." };
  }
}
