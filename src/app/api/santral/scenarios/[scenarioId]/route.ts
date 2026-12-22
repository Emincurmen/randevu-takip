import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  fallbackCallingHoursFromTenant,
  mapScenarioRow,
  replanFirmByTenantId,
} from "@/lib/santral/appointment-calls";
import { isSantralConfigured, santral } from "@/lib/santral/client";
import { requireSantralTenant, santralErrorResponse } from "@/lib/santral/route-auth";
import { validateScenario, type Scenario, type ScenarioBody } from "@/lib/santral/scenario";
import { scenarioInputSchema } from "@/lib/santral/scenario-schema";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ scenarioId: string }> };

function parseBigIntId(raw: string): bigint | null {
  if (!/^\d+$/.test(raw)) return null;
  try {
    return BigInt(raw);
  } catch {
    return null;
  }
}

export async function PATCH(req: Request, context: Ctx) {
  const auth = await requireSantralTenant("settings_manage");
  if (!auth.ok) return auth.response;
  const { scenarioId } = await context.params;
  const id = parseBigIntId(scenarioId);
  if (!id) {
    return NextResponse.json({ ok: false, error: "Geçersiz senaryo kimliği." }, { status: 400 });
  }

  const existing = await db.callScenario.findFirst({
    where: { id, firmId: auth.firmId },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "Senaryo bulunamadı." }, { status: 404 });
  }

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
      // Fallback to local hours
    }
  }

  const candidate: Scenario = {
    id: scenarioId,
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
    const bodyJson: ScenarioBody = {
      message: candidate.message,
      keys: candidate.keys,
      timing: candidate.timing,
      min_lead_minutes: candidate.min_lead_minutes,
      late: candidate.late,
      on_no_key: candidate.on_no_key,
      on_unreachable: candidate.on_unreachable,
    };

    const updated = await db.$transaction(async (tx) => {
      if (parsed.data.isDefault && !existing.isDefault) {
        await tx.callScenario.updateMany({
          where: { firmId: auth.firmId, isDefault: true },
          data: { isDefault: false },
        });
      }
      return tx.callScenario.update({
        where: { id },
        data: {
          name: parsed.data.name,
          ...(parsed.data.isDefault ? { isDefault: true } : {}),
          body: bodyJson as unknown as Prisma.InputJsonValue,
        },
      });
    });

    const replannedCount = await replanFirmByTenantId(auth.firmId);
    return NextResponse.json({
      ok: true,
      scenario: mapScenarioRow(updated),
      replannedCount,
    });
  } catch (err) {
    return santralErrorResponse(err);
  }
}

export async function DELETE(_req: Request, context: Ctx) {
  const auth = await requireSantralTenant("settings_manage");
  if (!auth.ok) return auth.response;
  const { scenarioId } = await context.params;
  const id = parseBigIntId(scenarioId);
  if (!id) {
    return NextResponse.json({ ok: false, error: "Geçersiz senaryo kimliği." }, { status: 400 });
  }

  const all = await db.callScenario.findMany({
    where: { firmId: auth.firmId },
    orderBy: [{ isDefault: "desc" }, { id: "asc" }],
  });
  const target = all.find((s) => s.id === id);
  if (!target) {
    return NextResponse.json({ ok: false, error: "Senaryo bulunamadı." }, { status: 404 });
  }
  if (all.length <= 1) {
    return NextResponse.json(
      { ok: false, error: "En az bir arama senaryosu bulunmalıdır." },
      { status: 409 }
    );
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.callScenario.delete({ where: { id } });
      if (target.isDefault) {
        const nextDefault = all.find((s) => s.id !== id);
        if (nextDefault) {
          await tx.callScenario.update({
            where: { id: nextDefault.id },
            data: { isDefault: true },
          });
        }
      }
    });

    const replannedCount = await replanFirmByTenantId(auth.firmId);
    return NextResponse.json({ ok: true, replannedCount });
  } catch (err) {
    return santralErrorResponse(err);
  }
}
