import { NextResponse } from "next/server";
import { z } from "zod";
import { clearCallingHours, replanFirmByTenantId } from "@/lib/santral/appointment-calls";
import { invalidateFirmCache, santral } from "@/lib/santral/client";
import { requireSantralTenant, santralErrorResponse } from "@/lib/santral/route-auth";
import { toE164 } from "@/lib/santral/scenario";

export const runtime = "nodejs";

const settingsPatchSchema = z.object({
  call_interval_seconds: z.number().int().min(1).max(86_400).optional(),
  calling_hours: z
    .object({
      days: z.array(z.number().int().min(1).max(7)).min(1, "En az bir gün seçin."),
      start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Başlangıç saati SS:DD olmalı."),
      end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Bitiş saati SS:DD olmalı."),
    })
    .optional(),
  retry: z
    .object({
      max_attempts: z.number().int().min(1).max(5),
      wait_seconds: z.number().int().min(300).max(86_400),
    })
    .optional(),
  agent_number: z.string().trim().nullable().optional(),
  calls_paused: z.boolean().optional(),
});

export async function GET() {
  const auth = await requireSantralTenant("settings_manage");
  if (!auth.ok) return auth.response;

  try {
    const subscriber = await santral(auth.firmId).get();
    return NextResponse.json({
      ok: true,
      subscriber: {
        id: subscriber.id,
        name: subscriber.name,
        status: subscriber.status,
        suspended_reason: subscriber.suspended_reason,
        settings: subscriber.settings,
      },
    });
  } catch (err) {
    return santralErrorResponse(err);
  }
}

export async function PATCH(req: Request) {
  const auth = await requireSantralTenant("settings_manage");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const parsed = settingsPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Ayarları kontrol edin." },
      { status: 422 }
    );
  }

  const patch: Record<string, unknown> = {};
  if (parsed.data.call_interval_seconds !== undefined) {
    patch.call_interval_seconds = parsed.data.call_interval_seconds;
  }
  if (parsed.data.calling_hours !== undefined) {
    if (parsed.data.calling_hours.start >= parsed.data.calling_hours.end) {
      return NextResponse.json(
        { ok: false, error: "Başlangıç saati bitiş saatinden önce olmalıdır." },
        { status: 422 }
      );
    }
    patch.calling_hours = parsed.data.calling_hours;
  }
  if (parsed.data.retry !== undefined) {
    patch.retry = parsed.data.retry;
  }
  if (parsed.data.agent_number !== undefined) {
    if (!parsed.data.agent_number) {
      patch.agent_number = null;
    } else {
      const e164 = toE164(parsed.data.agent_number);
      if (!e164) {
        return NextResponse.json(
          { ok: false, error: "Geçerli bir temsilci telefon numarası girin." },
          { status: 422 }
        );
      }
      patch.agent_number = e164;
    }
  }
  if (parsed.data.calls_paused !== undefined) {
    patch.calls_paused = parsed.data.calls_paused;
  }

  try {
    const subscriber = await santral(auth.firmId).saveSettings(patch);
    clearCallingHours(auth.firmId);
    invalidateFirmCache(auth.firmId);

    const shouldReplan =
      parsed.data.calling_hours !== undefined ||
      parsed.data.call_interval_seconds !== undefined;
    const replannedCount = shouldReplan
      ? await replanFirmByTenantId(auth.firmId)
      : 0;

    return NextResponse.json({
      ok: true,
      subscriber: {
        id: subscriber.id,
        name: subscriber.name,
        status: subscriber.status,
        suspended_reason: subscriber.suspended_reason,
        settings: subscriber.settings,
      },
      replannedCount,
    });
  } catch (err) {
    return santralErrorResponse(err);
  }
}
