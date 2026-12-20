// Pure TypeScript leg planner — ZERO DB or framework imports.
// Shared identically between server-side booking engine and client-side live preview.

import {
  isValidTimeKey,
  minutesToTimeStrict,
  roundUpToSlot,
  timeToMinutes,
  type SchedulingSettings,
} from "./working-hours";

export interface AppointmentServiceLine {
  serviceId: string;
  serviceName: string;
  durationMinutes: number;
  price: number;
}

export interface BookingStep {
  serviceId: string;
  staffId: string;
}

export interface ResolvedServiceInfo {
  id: string;
  name: string;
  durationMinutes: number;
  price: number;
  isActive: boolean;
  specialistIds: string[];
}

export interface ResolvedStaffInfo {
  id: string;
  name: string;
  isActive: boolean;
}

export interface BookingLegPlan {
  legIndex: number;
  staffId: string;
  staffName: string;
  services: AppointmentServiceLine[];
  rawDurationMinutes: number;
  durationMinutes: number;
  startTime: string;
  endTime: string;
  price: number;
}

export interface BuildLegsInput {
  steps: BookingStep[];
  startTime: string;
  services: Map<string, ResolvedServiceInfo>;
  staff: Map<string, ResolvedStaffInfo>;
  settings: SchedulingSettings;
  /** When true (reschedule), skips isActive check on services/staff and keeps existing snapshots. */
  allowInactive?: boolean;
}

export type BuildLegsResult =
  | { ok: true; legs: BookingLegPlan[] }
  | { ok: false; error: string };

export function buildLegs(input: BuildLegsInput): BuildLegsResult {
  const { steps, startTime, services, staff, settings, allowInactive = false } = input;

  if (steps.length === 0) {
    return { ok: false, error: "En az bir işlem seçilmeli." };
  }
  if (!isValidTimeKey(startTime)) {
    return { ok: false, error: "Geçerli bir başlangıç saati seçilmelidir (SS:dd)." };
  }

  const groups: BookingStep[][] = [];
  for (const step of steps) {
    const service = services.get(step.serviceId);
    if (!service) return { ok: false, error: "Seçilen hizmet bulunamadı." };
    if (!allowInactive && !service.isActive) {
      return { ok: false, error: `${service.name} artık aktif değil.` };
    }
    const staffMember = staff.get(step.staffId);
    if (!staffMember) return { ok: false, error: "Seçilen uzman bulunamadı." };
    if (!allowInactive && !staffMember.isActive) {
      return { ok: false, error: `${staffMember.name} artık aktif değil.` };
    }
    if (
      !allowInactive &&
      service.specialistIds.length > 0 &&
      !service.specialistIds.includes(step.staffId)
    ) {
      return {
        ok: false,
        error: `${staffMember.name}, ${service.name} hizmetini yapamıyor.`,
      };
    }

    const last = groups[groups.length - 1];
    if (last && last[0].staffId === step.staffId) {
      last.push(step);
    } else {
      groups.push([step]);
    }
  }

  const legs: BookingLegPlan[] = [];
  let cursorMinutes = timeToMinutes(startTime);

  for (let index = 0; index < groups.length; index++) {
    const group = groups[index];
    const staffId = group[0].staffId;
    const staffMember = staff.get(staffId)!;
    const lines: AppointmentServiceLine[] = group.map((step) => {
      const service = services.get(step.serviceId)!;
      return {
        serviceId: service.id,
        serviceName: service.name,
        durationMinutes: service.durationMinutes,
        price: service.price,
      };
    });

    const rawDurationMinutes =
      lines.reduce((sum, l) => sum + l.durationMinutes, 0) +
      Math.max(0, settings.serviceRecoveryMinutes);
    const durationMinutes = roundUpToSlot(
      rawDurationMinutes,
      settings.schedulingSlotMinutes
    );

    const legStartMinutes =
      index === 0
        ? cursorMinutes
        : cursorMinutes + Math.max(0, settings.crossStaffTransitionMinutes);
    const legEndMinutes = legStartMinutes + durationMinutes;

    if (legStartMinutes >= 1440 || legEndMinutes > 1440) {
      return {
        ok: false,
        error: "Seçilen hizmetlerin toplam süresi gün sonunu (24:00) aşıyor. Lütfen daha erken bir saat seçin.",
      };
    }

    const legStartStr = minutesToTimeStrict(legStartMinutes);
    const legEndStr = minutesToTimeStrict(legEndMinutes);
    if (!legStartStr || !legEndStr || legEndStr === "24:00") {
      return {
        ok: false,
        error: "Seçilen hizmetlerin toplam süresi gün sonunu aşıyor. Lütfen daha erken bir saat seçin.",
      };
    }

    legs.push({
      legIndex: index,
      staffId,
      staffName: staffMember.name,
      services: lines,
      rawDurationMinutes,
      durationMinutes,
      startTime: legStartStr,
      endTime: legEndStr,
      price: lines.reduce((sum, l) => sum + l.price, 0),
    });

    cursorMinutes = legEndMinutes;
  }

  return { ok: true, legs };
}
