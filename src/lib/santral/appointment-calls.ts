// Server-only appointment <-> Santral scenario scheduling bridge (Bölüm 8.5).
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { normalizeWorkingHours, type DayKey } from "@/lib/scheduling/working-hours";
import { isSantralConfigured, santral, type SantralError } from "./client";
import { registerClearCallingHoursHook, upsertCall } from "./call-jobs";
import {
  buildCall,
  DEFAULT_SCENARIO_BODY,
  DEFAULT_SCENARIO_NAME,
  planCall,
  todayKeyTR,
  toE164,
  type AppointmentCallJobSummary,
  type CallingHours,
  type Scenario,
  type ScenarioAppointment,
  type ScenarioBody,
  type ScenarioOptionItem,
} from "./scenario";

const globalForHoursCache = globalThis as unknown as {
  __santralHoursCache?: Map<string, { at: number; hours: CallingHours }>;
};
const hoursCache =
  globalForHoursCache.__santralHoursCache ??
  new Map<string, { at: number; hours: CallingHours }>();
globalForHoursCache.__santralHoursCache = hoursCache;

export const clearCallingHours = (firmId: string) => {
  hoursCache.delete(firmId);
};

registerClearCallingHoursHook(clearCallingHours);

const DAY_NUM_MAP: { key: DayKey; num: number }[] = [
  { key: "mon", num: 1 },
  { key: "tue", num: 2 },
  { key: "wed", num: 3 },
  { key: "thu", num: 4 },
  { key: "fri", num: 5 },
  { key: "sat", num: 6 },
  { key: "sun", num: 7 },
];

export async function fallbackCallingHoursFromTenant(
  firmId: string
): Promise<CallingHours> {
  const settings = await db.tenantSettings.findUnique({
    where: { tenantId: firmId },
    select: { workingHours: true },
  });
  const wh = normalizeWorkingHours(settings?.workingHours);
  const days: number[] = [];
  let minStart = "09:00";
  let maxEnd = "19:00";
  let initialized = false;

  for (const { key, num } of DAY_NUM_MAP) {
    const entry = wh[key];
    if (entry.isOpen) {
      days.push(num);
      if (!initialized) {
        minStart = entry.open;
        maxEnd = entry.close;
        initialized = true;
      } else {
        if (entry.open < minStart) minStart = entry.open;
        if (entry.close > maxEnd) maxEnd = entry.close;
      }
    }
  }

  return {
    days: days.length > 0 ? days : [1, 2, 3, 4, 5, 6],
    start: minStart,
    end: maxEnd,
  };
}

/** Firmanın arama saatleri santralde durur. 10 dakika saklanır. Santral erişilemezse işletme saatlerine düşer. */
export async function callingHours(firmId: string): Promise<CallingHours> {
  const cached = hoursCache.get(firmId);
  if (cached && Date.now() - cached.at < 600_000) {
    return cached.hours;
  }

  if (isSantralConfigured()) {
    try {
      const hours = (await santral(firmId).get()).settings.calling_hours;
      hoursCache.set(firmId, { at: Date.now(), hours });
      return hours;
    } catch (err) {
      console.warn(
        "[santral] callingHours fallback to local working hours:",
        firmId,
        (err as SantralError)?.code ?? "UNAVAILABLE"
      );
    }
  }

  return fallbackCallingHoursFromTenant(firmId);
}

export function mapScenarioRow(row: {
  id: bigint;
  name: string;
  isDefault: boolean;
  body: unknown;
  updatedAt: Date;
}): Scenario & { isDefault: boolean; updatedAt: string } {
  const raw = (row.body && typeof row.body === "object"
    ? row.body
    : DEFAULT_SCENARIO_BODY) as Partial<ScenarioBody>;
  return {
    id: row.id.toString(),
    name: row.name,
    isDefault: row.isDefault,
    updatedAt: row.updatedAt.toISOString(),
    message:
      typeof raw.message === "string"
        ? raw.message
        : DEFAULT_SCENARIO_BODY.message,
    keys:
      raw.keys && typeof raw.keys === "object"
        ? raw.keys
        : DEFAULT_SCENARIO_BODY.keys,
    timing: raw.timing ?? DEFAULT_SCENARIO_BODY.timing,
    min_lead_minutes:
      typeof raw.min_lead_minutes === "number"
        ? raw.min_lead_minutes
        : DEFAULT_SCENARIO_BODY.min_lead_minutes,
    late: raw.late === "skip" ? "skip" : "asap",
    on_no_key: raw.on_no_key === "callback" ? "callback" : "none",
    on_unreachable: raw.on_unreachable === "none" ? "none" : "callback",
  };
}

/** Firmanın hiç senaryosu yoksa Bölüm 12 varsayılan randevu senaryosunu oluşturur. */
export async function ensureDefaultScenario(firmId: string) {
  const count = await db.callScenario.count({ where: { firmId } });
  if (count > 0) return;
  try {
    await db.callScenario.create({
      data: {
        firmId,
        name: DEFAULT_SCENARIO_NAME,
        isDefault: true,
        body: DEFAULT_SCENARIO_BODY as unknown as Prisma.InputJsonValue,
      },
    });
  } catch {
    // Concurrent insert safe (partial unique index call_scenarios_default)
  }
}

export async function getFirmScenarios(firmId: string) {
  await ensureDefaultScenario(firmId);
  const rows = await db.callScenario.findMany({
    where: { firmId },
    orderBy: [{ isDefault: "desc" }, { id: "asc" }],
  });
  return rows.map(mapScenarioRow);
}

export async function getFirmScenarioOptions(
  firmId: string
): Promise<ScenarioOptionItem[]> {
  const rows = await db.callScenario.findMany({
    where: { firmId },
    select: { id: true, name: true, isDefault: true },
    orderBy: [{ isDefault: "desc" }, { id: "asc" }],
  });
  return rows.map((r) => ({
    id: r.id.toString(),
    name: r.name,
    isDefault: r.isDefault,
  }));
}

export async function getScenarioForGroup(
  firmId: string,
  callScenarioId: bigint | null
): Promise<Scenario | null> {
  if (callScenarioId) {
    const specific = await db.callScenario.findFirst({
      where: { id: callScenarioId, firmId },
    });
    if (specific) return mapScenarioRow(specific);
  }
  await ensureDefaultScenario(firmId);
  const fallback = await db.callScenario.findFirst({
    where: { firmId },
    orderBy: [{ isDefault: "desc" }, { id: "asc" }],
  });
  return fallback ? mapScenarioRow(fallback) : null;
}

export type ScheduleResult =
  | { planned: true; scheduled_at: string; expires_at: string }
  | { planned: false; reason: string };

/**
 * Randevu eklenince, saati ya da telefonu değişince, iptal edilince ve senaryo değişince çağrılır.
 * appt null: randevu silindi, onaylandı ya da iptal edildi.
 */
export async function scheduleAppointment(
  firm: { id: string; name: string },
  scenario: Scenario | null,
  apptId: string,
  appt: ScenarioAppointment | null
): Promise<ScheduleResult> {
  const stop = async (reason: string): Promise<ScheduleResult> => {
    await upsertCall(firm.id, "randevu", apptId, null);
    return { planned: false, reason };
  };

  if (!appt) return stop("Randevu iptal edildi veya kapatıldı.");
  if (!scenario) return stop("Bu randevu için arama senaryosu seçilmemiş.");

  const hours = await callingHours(firm.id);
  const plan = planCall(appt.at, scenario, hours);
  if (!plan.ok) return stop(plan.reason);

  const call = buildCall(scenario, appt, firm.name, plan);
  if ("error" in call) return stop(call.error);

  // Santrale aramadan 1 saat önce gönderilir. O ana kadar değişiklikler yalnız uygulamada güncellenir.
  const sendAt = new Date(Math.max(Date.now(), Date.parse(plan.scheduled_at) - 3_600_000));
  await upsertCall(firm.id, "randevu", appt.id, call, sendAt);
  return { planned: true, scheduled_at: plan.scheduled_at, expires_at: plan.expires_at };
}

/**
 * AppointmentGroup kimliği ile otomatik arama planlar veya iptal eder.
 * Arama modülü kapalıysa hiçbir şeye dokunmaz.
 * Santral geçici olarak erişilemez olsa bile randevu kaydı hata vermez.
 */
export async function scheduleAppointmentGroupById(
  tenantId: string,
  groupId: string
): Promise<ScheduleResult | null> {
  try {
    const tenant = await db.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        name: true,
        subscription: { select: { callModuleEnabled: true } },
      },
    });
    if (!tenant?.subscription?.callModuleEnabled) return null;

    const group = await db.appointmentGroup.findFirst({
      where: { id: groupId, tenantId },
      include: {
        customer: {
          select: {
            id: true,
            fullName: true,
            phoneNormalized: true,
            phoneRaw: true,
            noCalls: true,
          },
        },
        appointments: { orderBy: { legIndex: "asc" } },
      },
    });

    if (!group || group.appointments.length === 0) {
      await upsertCall(tenantId, "randevu", groupId, null);
      return { planned: false, reason: "Randevu bulunamadı." };
    }

    const first = group.appointments[0];
    if (first.status !== "PENDING") {
      await upsertCall(tenantId, "randevu", groupId, null);
      return { planned: false, reason: "Randevu zaten sonuçlandı veya onaylandı." };
    }

    if (group.customer.noCalls) {
      await upsertCall(tenantId, "randevu", groupId, null);
      return { planned: false, reason: "Müşteri aranmak istemiyor." };
    }

    const e164 =
      toE164(group.customer.phoneNormalized) ?? toE164(group.customer.phoneRaw);
    if (!e164) {
      await upsertCall(tenantId, "randevu", groupId, null);
      return { planned: false, reason: "Müşterinin telefon numarası geçerli değil." };
    }

    const apptAt = new Date(`${first.date}T${first.startTime}:00+03:00`);
    if (Number.isNaN(apptAt.getTime())) {
      await upsertCall(tenantId, "randevu", groupId, null);
      return { planned: false, reason: "Randevu tarihi geçersiz." };
    }

    const scenario = await getScenarioForGroup(tenantId, group.callScenarioId);
    return await scheduleAppointment(
      { id: tenant.id, name: tenant.name },
      scenario,
      group.id,
      {
        id: group.id,
        at: apptAt,
        phone: e164,
        name: group.customer.fullName,
        contactId: group.customer.id,
      }
    );
  } catch (err) {
    console.error("[santral] scheduleAppointmentGroupById:", tenantId, groupId, err);
    return null;
  }
}

/** Senaryo veya arama saatleri değişince firmanın gelecekteki bekleyen randevularını yeniden planlar. */
export async function replanFirmByTenantId(tenantId: string): Promise<number> {
  clearCallingHours(tenantId);

  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    select: {
      id: true,
      name: true,
      subscription: { select: { callModuleEnabled: true } },
    },
  });
  if (!tenant?.subscription?.callModuleEnabled) return 0;

  await ensureDefaultScenario(tenantId);
  const scenarios = await db.callScenario.findMany({
    where: { firmId: tenantId },
  });
  const scenarioById = new Map<string, Scenario>();
  let defaultScenario: Scenario | null = null;
  for (const row of scenarios) {
    const mapped = mapScenarioRow(row);
    scenarioById.set(mapped.id, mapped);
    if (row.isDefault || !defaultScenario) {
      defaultScenario = mapped;
    }
  }

  const today = todayKeyTR();
  const groups = await db.appointmentGroup.findMany({
    where: {
      tenantId,
      date: { gte: today },
      appointments: { some: { status: "PENDING" } },
    },
    include: {
      customer: {
        select: {
          id: true,
          fullName: true,
          phoneNormalized: true,
          phoneRaw: true,
          noCalls: true,
        },
      },
      appointments: { orderBy: { legIndex: "asc" } },
    },
  });

  let plannedCount = 0;
  for (const group of groups) {
    const first = group.appointments[0];
    if (!first || first.status !== "PENDING") continue;

    if (group.customer.noCalls) {
      await scheduleAppointment({ id: tenant.id, name: tenant.name }, null, group.id, null);
      continue;
    }

    const e164 =
      toE164(group.customer.phoneNormalized) ?? toE164(group.customer.phoneRaw);
    if (!e164) {
      await scheduleAppointment({ id: tenant.id, name: tenant.name }, null, group.id, null);
      continue;
    }

    const apptAt = new Date(`${first.date}T${first.startTime}:00+03:00`);
    if (Number.isNaN(apptAt.getTime())) continue;

    const scenario = group.callScenarioId
      ? (scenarioById.get(group.callScenarioId.toString()) ?? defaultScenario)
      : defaultScenario;

    const result = await scheduleAppointment(
      { id: tenant.id, name: tenant.name },
      scenario,
      group.id,
      {
        id: group.id,
        at: apptAt,
        phone: e164,
        name: group.customer.fullName,
        contactId: group.customer.id,
      }
    );
    if (result.planned) plannedCount++;
  }

  return plannedCount;
}

export async function replanCustomerFutureAppointments(
  tenantId: string,
  customerId: string
): Promise<number> {
  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    select: { subscription: { select: { callModuleEnabled: true } } },
  });
  if (!tenant?.subscription?.callModuleEnabled) return 0;

  const today = todayKeyTR();
  const groups = await db.appointmentGroup.findMany({
    where: {
      tenantId,
      customerId,
      date: { gte: today },
      appointments: { some: { status: "PENDING" } },
    },
    select: { id: true },
  });

  let planned = 0;
  for (const g of groups) {
    const res = await scheduleAppointmentGroupById(tenantId, g.id);
    if (res?.planned) planned++;
  }
  return planned;
}

/** Randevu gruplarının en güncel call_jobs satırlarını tek sorguda yükler. */
export async function getLatestCallJobsForGroups(
  tenantId: string,
  groupIds: string[]
): Promise<Map<string, AppointmentCallJobSummary>> {
  const map = new Map<string, AppointmentCallJobSummary>();
  if (groupIds.length === 0) return map;

  const rows = await db.$queryRaw<
    {
      id: bigint;
      ref_id: string;
      status: string;
      call_id: string | null;
      call_status: string | null;
      outcome: string | null;
      pressed_key: string | null;
      result: string | null;
      result_text: string | null;
      scheduled_at: string | null;
      expires_at: Date;
      error_code: string | null;
      error_message: string | null;
    }[]
  >`
    SELECT DISTINCT ON (ref_id)
      id,
      ref_id,
      status,
      call_id,
      call_status,
      outcome,
      pressed_key,
      result,
      result_text,
      payload->>'scheduled_at' AS scheduled_at,
      expires_at,
      error_code,
      error_message
    FROM call_jobs
    WHERE firm_id = ${tenantId}
      AND ref_type = 'randevu'
      AND ref_id = ANY(${groupIds}::text[])
    ORDER BY ref_id, id DESC
  `;

  for (const r of rows) {
    map.set(r.ref_id, {
      id: r.id.toString(),
      status: r.status,
      callId: r.call_id,
      callStatus: r.call_status,
      outcome: r.outcome,
      pressedKey: r.pressed_key,
      result: r.result,
      resultText: r.result_text,
      scheduledAt: r.scheduled_at,
      expiresAt: r.expires_at ? r.expires_at.toISOString() : null,
      errorCode: r.error_code,
      errorMessage: r.error_message,
    });
  }

  return map;
}

export async function countPendingCallbacks(tenantId: string): Promise<number> {
  const rows = await db.$queryRaw<{ count: bigint }[]>`
    SELECT COUNT(*)::bigint AS count
    FROM call_jobs
    WHERE firm_id = ${tenantId}
      AND result IN ('callback', 'reschedule')
      AND handled_at IS NULL
  `;
  return Number(rows[0]?.count ?? 0);
}
