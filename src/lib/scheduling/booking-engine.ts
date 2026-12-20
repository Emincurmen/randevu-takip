import type { AppointmentSource, AppointmentStatus, Prisma } from "@prisma/client";
import type { DbTransactionClient } from "@/lib/db";
import {
  buildLegs,
  type AppointmentServiceLine,
  type BookingLegPlan,
  type BookingStep,
  type ResolvedServiceInfo,
  type ResolvedStaffInfo,
} from "./leg-planner";
import {
  DEFAULT_SCHEDULING_SETTINGS,
  DEFAULT_WORKING_HOURS,
  getDayKeyFromDateKey,
  isRangeWithinWorkingHours,
  isValidDateKey,
  isValidTimeKey,
  minutesToTimeStrict,
  normalizeWorkingHours,
  timeToMinutes,
  type SchedulingSettings,
} from "./working-hours";

export type { BookingStep, BookingLegPlan, AppointmentServiceLine };

export interface PreservedLegSnapshot {
  staffId: string;
  staffName: string;
  services: AppointmentServiceLine[];
  rawDurationMinutes: number;
  durationMinutes: number;
  price: number;
}

export interface ReserveAppointmentGroupInput {
  tenantId: string;
  steps?: BookingStep[];
  /** Used for atomic reschedule when previously booked services/staff may now be inactive. */
  preserveSnapshots?: PreservedLegSnapshot[];
  date: string;
  startTime: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  notes?: string;
  source: AppointmentSource;
  createdById?: string | null;
  excludeGroupId?: string;
  rescheduledFromGroupId?: string | null;
}

export interface ReservedLeg {
  appointmentId: string;
  staffId: string;
  staffName: string;
  services: AppointmentServiceLine[];
  startTime: string;
  endTime: string;
  durationMinutes: number;
  price: number;
}

export type ReserveAppointmentGroupResult =
  | { ok: true; groupId: string; legs: ReservedLeg[] }
  | { ok: false; error: string };

const CONFLICTING_STATUSES: AppointmentStatus[] = [
  "PENDING",
  "CONFIRMED",
  "COMPLETED",
  "NO_SHOW",
];

/**
 * Atomically reserves an AppointmentGroup and all its Appointment legs inside an active Prisma transaction.
 * Decision A3: ALL appointments start with status PENDING.
 */
export async function reserveAppointmentGroup(
  tx: DbTransactionClient,
  input: ReserveAppointmentGroupInput
): Promise<ReserveAppointmentGroupResult> {
  if (!isValidDateKey(input.date)) {
    return { ok: false, error: "Geçersiz randevu tarihi." };
  }
  if (!isValidTimeKey(input.startTime)) {
    return { ok: false, error: "Geçersiz başlangıç saati." };
  }

  const settingsRecord = await tx.tenantSettings.findUnique({
    where: { tenantId: input.tenantId },
  });

  const workingHours = settingsRecord
    ? normalizeWorkingHours(settingsRecord.workingHours)
    : DEFAULT_WORKING_HOURS;

  const schedulingSettings: SchedulingSettings = {
    serviceRecoveryMinutes:
      settingsRecord?.serviceRecoveryMinutes ??
      DEFAULT_SCHEDULING_SETTINGS.serviceRecoveryMinutes,
    schedulingSlotMinutes:
      settingsRecord?.schedulingSlotMinutes ??
      DEFAULT_SCHEDULING_SETTINGS.schedulingSlotMinutes,
    crossStaffTransitionMinutes:
      settingsRecord?.crossStaffTransitionMinutes ??
      DEFAULT_SCHEDULING_SETTINGS.crossStaffTransitionMinutes,
  };

  let legs: BookingLegPlan[] = [];

  if (input.preserveSnapshots && input.preserveSnapshots.length > 0) {
    let cursorMinutes = timeToMinutes(input.startTime);
    for (let i = 0; i < input.preserveSnapshots.length; i++) {
      const snap = input.preserveSnapshots[i];
      const legStartMinutes =
        i === 0
          ? cursorMinutes
          : cursorMinutes + Math.max(0, schedulingSettings.crossStaffTransitionMinutes);
      const legEndMinutes = legStartMinutes + snap.durationMinutes;
      const startStr = minutesToTimeStrict(legStartMinutes);
      const endStr = minutesToTimeStrict(legEndMinutes);
      if (!startStr || !endStr || legEndMinutes >= 1440) {
        return {
          ok: false,
          error: "Ertelenen randevunun bitiş saati gün sonunu aşıyor.",
        };
      }
      legs.push({
        legIndex: i,
        staffId: snap.staffId,
        staffName: snap.staffName,
        services: snap.services,
        rawDurationMinutes: snap.rawDurationMinutes,
        durationMinutes: snap.durationMinutes,
        startTime: startStr,
        endTime: endStr,
        price: snap.price,
      });
      cursorMinutes = legEndMinutes;
    }
  } else {
    const steps = input.steps ?? [];
    if (steps.length === 0) {
      return { ok: false, error: "En az bir hizmet seçilmelidir." };
    }

    const uniqueServiceIds = [...new Set(steps.map((s) => s.serviceId))];
    const uniqueStaffIds = [...new Set(steps.map((s) => s.staffId))];

    const [serviceRows, staffRows] = await Promise.all([
      tx.service.findMany({
        where: { tenantId: input.tenantId, id: { in: uniqueServiceIds } },
        include: { specialists: { select: { userId: true } } },
      }),
      tx.user.findMany({
        where: { tenantId: input.tenantId, id: { in: uniqueStaffIds } },
        select: { id: true, fullName: true, isActive: true, isBookable: true },
      }),
    ]);

    const services = new Map<string, ResolvedServiceInfo>();
    for (const s of serviceRows) {
      services.set(s.id, {
        id: s.id,
        name: s.name,
        durationMinutes: s.durationMinutes,
        price: Number(s.price),
        isActive: s.isActive,
        specialistIds: s.specialists.map((sp) => sp.userId),
      });
    }

    const staff = new Map<string, ResolvedStaffInfo>();
    for (const u of staffRows) {
      staff.set(u.id, {
        id: u.id,
        name: u.fullName,
        isActive: u.isActive && u.isBookable,
      });
    }

    const built = buildLegs({
      steps,
      startTime: input.startTime,
      services,
      staff,
      settings: schedulingSettings,
    });
    if (!built.ok) return built;
    legs = built.legs;
  }

  // Working hours validation (falls back to DEFAULT_WORKING_HOURS if tenant has none)
  const dayKey = getDayKeyFromDateKey(input.date);
  const dayHours = workingHours[dayKey];
  for (const leg of legs) {
    if (!isRangeWithinWorkingHours(dayKey, leg.startTime, leg.endTime, workingHours)) {
      return {
        ok: false,
        error: dayHours.isOpen
          ? `Çalışma saatleri ${dayHours.open}–${dayHours.close} arasıdır. ${leg.staffName} için seçilen saat (${leg.startTime}–${leg.endTime}) bu aralığın dışında.`
          : "İşletme bu gün kapalı. Lütfen başka bir gün seçin.",
      };
    }
  }

  // Conflict check for all involved staff on that day
  const uniqueLegStaffIds = [...new Set(legs.map((l) => l.staffId))];
  const existingAppointments = await tx.appointment.findMany({
    where: {
      tenantId: input.tenantId,
      date: input.date,
      staffId: { in: uniqueLegStaffIds },
      status: { in: CONFLICTING_STATUSES },
      ...(input.excludeGroupId ? { groupId: { not: input.excludeGroupId } } : {}),
    },
    select: {
      staffId: true,
      startTime: true,
      endTime: true,
    },
  });

  for (const leg of legs) {
    const legStart = timeToMinutes(leg.startTime);
    const legEnd = timeToMinutes(leg.endTime);
    const hasConflict = existingAppointments.some((existing) => {
      if (existing.staffId !== leg.staffId) return false;
      const exStart = timeToMinutes(existing.startTime);
      const exEnd = timeToMinutes(existing.endTime);
      return legStart < exEnd && exStart < legEnd;
    });
    if (hasConflict) {
      return {
        ok: false,
        error: `${leg.staffName} ${leg.startTime}–${leg.endTime} arasında müsait değil. Lütfen başka bir saat seçin.`,
      };
    }
  }

  const group = await tx.appointmentGroup.create({
    data: {
      tenantId: input.tenantId,
      customerId: input.customerId,
      date: input.date,
      source: input.source,
      notes: input.notes?.trim() ?? "",
      rescheduledFromGroupId: input.rescheduledFromGroupId ?? null,
      createdById: input.createdById ?? null,
    },
  });

  const reservedLegs: ReservedLeg[] = [];
  for (const leg of legs) {
    const appt = await tx.appointment.create({
      data: {
        tenantId: input.tenantId,
        groupId: group.id,
        legIndex: leg.legIndex,
        legCount: legs.length,
        customerId: input.customerId,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        staffId: leg.staffId,
        staffName: leg.staffName,
        servicesSnapshot: leg.services as unknown as Prisma.InputJsonValue,
        rawDurationMinutes: leg.rawDurationMinutes,
        durationMinutes: leg.durationMinutes,
        date: input.date,
        startTime: leg.startTime,
        endTime: leg.endTime,
        status: "PENDING",
        price: leg.price,
      },
    });
    reservedLegs.push({
      appointmentId: appt.id,
      staffId: leg.staffId,
      staffName: leg.staffName,
      services: leg.services,
      startTime: leg.startTime,
      endTime: leg.endTime,
      durationMinutes: leg.durationMinutes,
      price: leg.price,
    });
  }

  return { ok: true, groupId: group.id, legs: reservedLegs };
}
