import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { fallbackCallingHoursFromTenant } from "@/lib/santral/appointment-calls";
import { isSantralConfigured, santral } from "@/lib/santral/client";
import { requireSantralTenant } from "@/lib/santral/route-auth";
import {
  fillMessage,
  planCall,
  sayDate,
  sayWhen,
  todayKeyTR,
  validateScenario,
  windowCapacity,
  type Scenario,
} from "@/lib/santral/scenario";
import { scenarioInputSchema } from "@/lib/santral/scenario-schema";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const auth = await requireSantralTenant("settings_manage");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const parsed = scenarioInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Senaryo alanlarını kontrol edin." },
      { status: 422 }
    );
  }

  let hours = await fallbackCallingHoursFromTenant(auth.firmId);
  let intervalSeconds = 300;
  let agentNumber: string | null = null;
  if (isSantralConfigured()) {
    try {
      const sub = await santral(auth.firmId).get();
      hours = sub.settings.calling_hours;
      intervalSeconds = sub.settings.call_interval_seconds;
      agentNumber = sub.settings.agent_number;
    } catch {
      // Fallback to local hours
    }
  }

  const scenario: Scenario = {
    id: "preview",
    name: parsed.data.name,
    message: parsed.data.message,
    keys: parsed.data.keys,
    timing: parsed.data.timing,
    min_lead_minutes: parsed.data.min_lead_minutes,
    late: parsed.data.late,
    on_no_key: parsed.data.on_no_key,
    on_unreachable: parsed.data.on_unreachable,
  };

  const validationErrors = validateScenario(scenario, hours, agentNumber);

  const today = todayKeyTR();
  const upcomingGroups = await db.appointmentGroup.findMany({
    where: {
      tenantId: auth.firmId,
      date: { gte: today },
      appointments: { some: { status: "PENDING" } },
    },
    include: {
      customer: { select: { fullName: true } },
      appointments: { orderBy: { legIndex: "asc" }, take: 1 },
    },
    orderBy: [{ date: "asc" }],
    take: 200,
  });

  const sorted = upcomingGroups
    .filter((g) => g.appointments.length > 0)
    .sort((a, b) => {
      const ta = `${a.date}T${a.appointments[0].startTime}`;
      const tb = `${b.date}T${b.appointments[0].startTime}`;
      return ta.localeCompare(tb);
    });

  const previews = sorted.slice(0, 5).map((g) => {
    const leg = g.appointments[0];
    const apptAt = new Date(`${leg.date}T${leg.startTime}:00+03:00`);
    const plan = planCall(apptAt, scenario, hours);
    const { tarih, saat } = sayDate(apptAt);
    const callAtMs = plan.ok ? Date.parse(plan.scheduled_at) : Date.now();
    const msg = fillMessage(scenario.message, {
      firma: auth.user.tenant.name,
      ad: g.customer.fullName,
      tarih,
      saat,
      ne_zaman: sayWhen(apptAt, callAtMs),
    });
    return {
      groupId: g.id,
      customerName: g.customer.fullName,
      date: leg.date,
      time: leg.startTime,
      plan,
      message: "text" in msg ? msg.text : msg.error,
    };
  });

  // Capacity warnings per planned call day (Section 8.3)
  const capacityWarnings: {
    day: string;
    count: number;
    capacity: number;
    windowLabel: string;
  }[] = [];

  if (scenario.timing.mode === "days_before" || scenario.timing.mode === "same_day") {
    const perDay = new Map<string, number>();
    for (const g of sorted) {
      const leg = g.appointments[0];
      const apptAt = new Date(`${leg.date}T${leg.startTime}:00+03:00`);
      const plan = planCall(apptAt, scenario, hours);
      if (plan.ok) {
        perDay.set(plan.day, (perDay.get(plan.day) ?? 0) + 1);
      }
    }
    const maxCap = windowCapacity(scenario.timing.window, hours, intervalSeconds);
    const windowLabel = `${scenario.timing.window.start}–${scenario.timing.window.end}`;
    for (const [day, count] of perDay.entries()) {
      if (count > maxCap) {
        capacityWarnings.push({ day, count, capacity: maxCap, windowLabel });
      }
    }
    capacityWarnings.sort((a, b) => a.day.localeCompare(b.day));
  }

  return NextResponse.json({
    ok: true,
    validationErrors,
    callingHours: hours,
    callIntervalSeconds: intervalSeconds,
    previews,
    capacityWarnings,
  });
}
