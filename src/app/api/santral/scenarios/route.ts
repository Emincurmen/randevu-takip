import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  ensureDefaultScenario,
  fallbackCallingHoursFromTenant,
  getFirmScenarios,
  mapScenarioRow,
  replanFirmByTenantId,
} from "@/lib/santral/appointment-calls";
import { isSantralConfigured, santral } from "@/lib/santral/client";
import { requireSantralTenant, santralErrorResponse } from "@/lib/santral/route-auth";
import { scenarioInputSchema } from "@/lib/santral/scenario-schema";
import { validateScenario, type Scenario, type ScenarioBody } from "@/lib/santral/scenario";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireSantralTenant([
    "settings_manage",
    "appointments_create",
    "appointments_view_all",
    "appointments_view_own",
  ]);
  if (!auth.ok) return auth.response;

  const scenarios = await getFirmScenarios(auth.firmId);

  let callingHours = await fallbackCallingHoursFromTenant(auth.firmId);
  let callIntervalSeconds = 300;
  let agentNumber: string | null = null;
  let hasConnectedLine = false;
  let santralAvailable = false;

  if (isSantralConfigured()) {
    try {
      const s = santral(auth.firmId);
      const [sub, lines] = await Promise.all([s.get(), s.lines()]);
      callingHours = sub.settings.calling_hours;
      callIntervalSeconds = sub.settings.call_interval_seconds;
      agentNumber = sub.settings.agent_number;
      hasConnectedLine = lines.data.some((l) => l.status === "connected" && l.enabled);
      santralAvailable = true;
    } catch {
      // Fallback to local hours if Santral temporarily unavailable
    }
  }

  return NextResponse.json({
    ok: true,
    scenarios,
    firmName: auth.user.tenant.name,
    callingHours,
    callIntervalSeconds,
    agentNumber,
    hasConnectedLine,
    santralAvailable,
  });
}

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
  let agentNumber: string | null = null;
  if (isSantralConfigured()) {
    try {
      const sub = await santral(auth.firmId).get();
      hours = sub.settings.calling_hours;
      agentNumber = sub.settings.agent_number;
    } catch {
      // Proceed with local hours
    }
  }

  const candidate: Scenario = {
    id: "new",
    name: parsed.data.name,
    message: parsed.data.message,
    keys: parsed.data.keys,
    timing: parsed.data.timing,
    min_lead_minutes: parsed.data.min_lead_minutes,
    late: parsed.data.late,
    on_no_key: parsed.data.on_no_key,
    on_unreachable: parsed.data.on_unreachable,
  };

  const errors = validateScenario(candidate, hours, agentNumber);
  if (Object.keys(errors).length > 0) {
    return NextResponse.json(
      {
        ok: false,
        error: Object.values(errors)[0] ?? "Senaryo geçerli değil.",
        details: errors,
      },
      { status: 422 }
    );
  }

  try {
    await ensureDefaultScenario(auth.firmId);
    const bodyJson: ScenarioBody = {
      message: candidate.message,
      keys: candidate.keys,
      timing: candidate.timing,
      min_lead_minutes: candidate.min_lead_minutes,
      late: candidate.late,
      on_no_key: candidate.on_no_key,
      on_unreachable: candidate.on_unreachable,
    };

    const created = await db.$transaction(async (tx) => {
      if (parsed.data.isDefault) {
        await tx.callScenario.updateMany({
          where: { firmId: auth.firmId, isDefault: true },
          data: { isDefault: false },
        });
      }
      return tx.callScenario.create({
        data: {
          firmId: auth.firmId,
          name: parsed.data.name,
          isDefault: Boolean(parsed.data.isDefault),
          body: bodyJson as unknown as Prisma.InputJsonValue,
        },
      });
    });

    const replannedCount = await replanFirmByTenantId(auth.firmId);
    return NextResponse.json(
      { ok: true, scenario: mapScenarioRow(created), replannedCount },
      { status: 201 }
    );
  } catch (err) {
    return santralErrorResponse(err);
  }
}
