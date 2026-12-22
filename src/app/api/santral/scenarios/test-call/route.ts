import { NextResponse } from "next/server";
import { z } from "zod";
import { fallbackCallingHoursFromTenant } from "@/lib/santral/appointment-calls";
import { santral } from "@/lib/santral/client";
import { requireSantralTenant, santralErrorResponse } from "@/lib/santral/route-auth";
import {
  fillMessage,
  santralKeys,
  sayDate,
  sayWhen,
  toE164,
  validateScenario,
  type Scenario,
} from "@/lib/santral/scenario";
import { scenarioInputSchema } from "@/lib/santral/scenario-schema";

export const runtime = "nodejs";

const testScenarioSchema = z.object({
  to: z.string().trim().min(7, "Deneme yapılacak telefon numarasını girin."),
  lineId: z.string().trim().optional(),
  scenario: scenarioInputSchema,
});

export async function POST(req: Request) {
  const auth = await requireSantralTenant("settings_manage");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const parsed = testScenarioSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." },
      { status: 422 }
    );
  }

  const to = toE164(parsed.data.to);
  if (!to) {
    return NextResponse.json(
      { ok: false, error: "Geçerli bir Türkiye telefon numarası girin (ör. 0532 111 22 33)." },
      { status: 422 }
    );
  }

  try {
    const s = santral(auth.firmId);
    const [sub, lines] = await Promise.all([s.get(), s.lines()]);
    const targetLine = parsed.data.lineId
      ? lines.data.find((l) => l.id === parsed.data.lineId)
      : lines.data.find((l) => l.status === "connected" && l.enabled);

    if (!targetLine) {
      return NextResponse.json(
        {
          ok: false,
          code: "LINE_NOT_CONNECTED",
          error: "Önce Ayarlar > Telefon Numarası ekranından bağlı bir numara ekleyin.",
        },
        { status: 409 }
      );
    }

    const hours =
      sub.settings.calling_hours ?? (await fallbackCallingHoursFromTenant(auth.firmId));
    const sc: Scenario = {
      id: "test",
      name: parsed.data.scenario.name,
      message: parsed.data.scenario.message,
      keys: parsed.data.scenario.keys,
      timing: parsed.data.scenario.timing,
      min_lead_minutes: parsed.data.scenario.min_lead_minutes,
      late: parsed.data.scenario.late,
      on_no_key: parsed.data.scenario.on_no_key,
      on_unreachable: parsed.data.scenario.on_unreachable,
    };

    const errors = validateScenario(sc, hours, sub.settings.agent_number);
    if (Object.keys(errors).length > 0) {
      return NextResponse.json(
        { ok: false, error: Object.values(errors)[0], details: errors },
        { status: 422 }
      );
    }

    const sampleAppt = new Date(Date.now() + 86_400_000);
    sampleAppt.setUTCHours(11, 30, 0, 0); // 14:30 TR
    const { tarih, saat } = sayDate(sampleAppt);
    const filled = fillMessage(sc.message, {
      firma: auth.user.tenant.name,
      ad: "Ayşe Yılmaz",
      tarih,
      saat,
      ne_zaman: sayWhen(sampleAppt, Date.now()),
    });
    if ("error" in filled) {
      return NextResponse.json({ ok: false, error: filled.error }, { status: 422 });
    }

    const call = await s.testCall(targetLine.id, to, {
      message: { text: filled.text },
      keys: santralKeys(sc.keys),
    });

    return NextResponse.json({ ok: true, call });
  } catch (err) {
    return santralErrorResponse(err);
  }
}
