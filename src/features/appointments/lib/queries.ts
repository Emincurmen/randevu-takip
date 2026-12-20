import type { Appointment, AppointmentGroup, PaymentMethod, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { maskPhone } from "@/lib/phone";
import type { AppointmentServiceLine } from "@/lib/scheduling/leg-planner";
import type {
  AppointmentGroupListItem,
  AppointmentListItem,
  AppointmentSiblingLeg,
} from "@/features/appointments/types";

export function parseServicesSnapshot(raw: unknown): AppointmentServiceLine[] {
  if (!Array.isArray(raw)) return [];
  const out: AppointmentServiceLine[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const serviceId = typeof obj.serviceId === "string" ? obj.serviceId : "";
    const serviceName =
      typeof obj.serviceName === "string"
        ? obj.serviceName
        : typeof obj.name === "string"
          ? obj.name
          : "Hizmet";
    const durationMinutes =
      typeof obj.durationMinutes === "number" && Number.isFinite(obj.durationMinutes)
        ? obj.durationMinutes
        : 0;
    const price =
      typeof obj.price === "number" && Number.isFinite(obj.price)
        ? obj.price
        : Number(obj.price) || 0;
    out.push({ serviceId, serviceName, durationMinutes, price });
  }
  return out;
}

export async function countPendingAppointmentGroups(
  tenantId: string,
  staffScopeId?: string | null
): Promise<number> {
  const rows = await db.appointment.findMany({
    where: {
      tenantId,
      status: "PENDING",
      ...(staffScopeId ? { staffId: staffScopeId } : {}),
    },
    select: { groupId: true },
    distinct: ["groupId"],
  });
  return rows.length;
}

export type AppointmentWithGroup = Appointment & {
  group: Pick<AppointmentGroup, "source" | "notes" | "createdAt">;
};

export function mapAppointmentLeg(
  row: AppointmentWithGroup,
  canViewPhone: boolean,
  siblingLegs?: AppointmentSiblingLeg[]
): AppointmentListItem {
  return {
    id: row.id,
    groupId: row.groupId,
    legIndex: row.legIndex,
    legCount: row.legCount,
    customerId: row.customerId,
    customerName: row.customerName,
    customerPhone: canViewPhone ? row.customerPhone : maskPhone(row.customerPhone),
    customerPhoneRaw: canViewPhone ? row.customerPhone : null,
    staffId: row.staffId,
    staffName: row.staffName,
    services: parseServicesSnapshot(row.servicesSnapshot),
    rawDurationMinutes: row.rawDurationMinutes,
    durationMinutes: row.durationMinutes,
    date: row.date,
    startTime: row.startTime,
    endTime: row.endTime,
    status: row.status,
    source: row.group.source,
    price: Number(row.price),
    notes: row.group.notes,
    cancelledReason: row.cancelledReason,
    confirmedAt: row.confirmedAt ? row.confirmedAt.toISOString() : null,
    confirmationMethod: row.confirmationMethod,
    whatsappSentAt: row.whatsappSentAt ? row.whatsappSentAt.toISOString() : null,
    whatsappSentCount: row.whatsappSentCount,
    autoCompletedAt: row.autoCompletedAt ? row.autoCompletedAt.toISOString() : null,
    siblingLegs,
  };
}

export type AppointmentGroupWithRelations = AppointmentGroup & {
  appointments: Appointment[];
  transaction: { paymentMethod: PaymentMethod } | null;
};

export function mapAppointmentGroup(
  group: AppointmentGroupWithRelations,
  canViewPhone: boolean
): AppointmentGroupListItem | null {
  if (group.appointments.length === 0) return null;
  const sortedLegs = [...group.appointments].sort((a, b) => a.legIndex - b.legIndex);
  const first = sortedLegs[0];
  const last = sortedLegs[sortedLegs.length - 1];

  const services: AppointmentServiceLine[] = [];
  const staffNamesSet = new Set<string>();
  const staffIdsSet = new Set<string>();
  let totalPrice = 0;
  let totalDurationMinutes = 0;
  let maxWhatsappCount = 0;
  let latestWhatsappAt: Date | null = null;
  let latestConfirmedAt: Date | null = null;

  const legs: AppointmentSiblingLeg[] = sortedLegs.map((leg) => {
    const legServices = parseServicesSnapshot(leg.servicesSnapshot);
    services.push(...legServices);
    staffNamesSet.add(leg.staffName);
    staffIdsSet.add(leg.staffId);
    totalPrice += Number(leg.price);
    totalDurationMinutes += leg.durationMinutes;
    if (leg.whatsappSentCount > maxWhatsappCount) {
      maxWhatsappCount = leg.whatsappSentCount;
    }
    if (leg.whatsappSentAt && (!latestWhatsappAt || leg.whatsappSentAt > latestWhatsappAt)) {
      latestWhatsappAt = leg.whatsappSentAt;
    }
    if (leg.confirmedAt && (!latestConfirmedAt || leg.confirmedAt > latestConfirmedAt)) {
      latestConfirmedAt = leg.confirmedAt;
    }
    return {
      id: leg.id,
      legIndex: leg.legIndex,
      staffId: leg.staffId,
      staffName: leg.staffName,
      startTime: leg.startTime,
      endTime: leg.endTime,
      services: legServices,
      price: Number(leg.price),
      status: leg.status,
    };
  });

  return {
    groupId: group.id,
    date: group.date,
    startTime: first.startTime,
    endTime: last.endTime,
    status: first.status,
    source: group.source,
    notes: group.notes,
    customerId: first.customerId,
    customerName: first.customerName,
    customerPhone: canViewPhone ? first.customerPhone : maskPhone(first.customerPhone),
    customerPhoneRaw: canViewPhone ? first.customerPhone : null,
    totalPrice,
    totalDurationMinutes,
    legCount: sortedLegs.length,
    services,
    staffNames: [...staffNamesSet],
    staffIds: [...staffIdsSet],
    confirmedAt: latestConfirmedAt ? (latestConfirmedAt as Date).toISOString() : null,
    confirmationMethod: first.confirmationMethod,
    whatsappSentAt: latestWhatsappAt ? (latestWhatsappAt as Date).toISOString() : null,
    whatsappSentCount: maxWhatsappCount,
    cancelledReason: first.cancelledReason,
    paymentMethod: group.transaction?.paymentMethod ?? null,
    legs,
    createdAt: group.createdAt.toISOString(),
  };
}

export async function getCalendarAppointments(params: {
  tenantId: string;
  startDate: string;
  endDate: string;
  staffScopeId?: string | null;
  canViewPhone: boolean;
}): Promise<AppointmentListItem[]> {
  const where: Prisma.AppointmentWhereInput = {
    tenantId: params.tenantId,
    date: { gte: params.startDate, lte: params.endDate },
    ...(params.staffScopeId ? { staffId: params.staffScopeId } : {}),
  };

  const rows = await db.appointment.findMany({
    where,
    include: {
      group: { select: { source: true, notes: true, createdAt: true } },
    },
    orderBy: [{ date: "asc" }, { startTime: "asc" }, { legIndex: "asc" }],
  });

  // Load sibling legs for multi-leg appointments so the detail popover shows the complete visit
  const multiGroupIds = [...new Set(rows.filter((r) => r.legCount > 1).map((r) => r.groupId))];
  const siblingsByGroup = new Map<string, AppointmentSiblingLeg[]>();

  if (multiGroupIds.length > 0) {
    const siblingRows = await db.appointment.findMany({
      where: { tenantId: params.tenantId, groupId: { in: multiGroupIds } },
      orderBy: [{ legIndex: "asc" }],
    });
    for (const leg of siblingRows) {
      const list = siblingsByGroup.get(leg.groupId) ?? [];
      list.push({
        id: leg.id,
        legIndex: leg.legIndex,
        staffId: leg.staffId,
        staffName: leg.staffName,
        startTime: leg.startTime,
        endTime: leg.endTime,
        services: parseServicesSnapshot(leg.servicesSnapshot),
        price: Number(leg.price),
        status: leg.status,
      });
      siblingsByGroup.set(leg.groupId, list);
    }
  }

  return rows.map((row) =>
    mapAppointmentLeg(row, params.canViewPhone, siblingsByGroup.get(row.groupId))
  );
}

export async function getAppointmentGroupsForDate(params: {
  tenantId: string;
  date: string;
  staffScopeId?: string | null;
  canViewPhone: boolean;
}): Promise<AppointmentGroupListItem[]> {
  const groups = await db.appointmentGroup.findMany({
    where: {
      tenantId: params.tenantId,
      date: params.date,
      appointments: {
        some: {
          tenantId: params.tenantId,
          status: { not: "RESCHEDULED" },
          ...(params.staffScopeId ? { staffId: params.staffScopeId } : {}),
        },
      },
    },
    include: {
      appointments: { orderBy: { legIndex: "asc" } },
      transaction: { select: { paymentMethod: true } },
    },
  });

  const mapped = groups
    .map((g) => mapAppointmentGroup(g, params.canViewPhone))
    .filter((item): item is AppointmentGroupListItem => item !== null);

  mapped.sort((a, b) => a.startTime.localeCompare(b.startTime));
  return mapped;
}
