import { NextResponse } from "next/server";
import { z } from "zod";
import { invalidateFirmCache, santral } from "@/lib/santral/client";
import { requireSantralTenant, santralErrorResponse } from "@/lib/santral/route-auth";
import { toE164, type Inbound } from "@/lib/santral/scenario";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ lineId: string }> };

const patchLineSchema = z.object({
  label: z.string().trim().max(100).nullable().optional(),
  enabled: z.boolean().optional(),
  inbound: z
    .discriminatedUnion("action", [
      z.object({
        action: z.literal("forward"),
        to: z.string().trim().min(7),
      }),
      z.object({
        action: z.literal("message"),
        text: z.string().trim().min(2).max(600),
      }),
    ])
    .optional(),
});

export async function GET(_req: Request, context: Ctx) {
  const auth = await requireSantralTenant("settings_manage");
  if (!auth.ok) return auth.response;
  const { lineId } = await context.params;
  try {
    const line = await santral(auth.firmId).line(lineId);
    return NextResponse.json({ ok: true, line });
  } catch (err) {
    return santralErrorResponse(err);
  }
}

export async function PATCH(req: Request, context: Ctx) {
  const auth = await requireSantralTenant("settings_manage");
  if (!auth.ok) return auth.response;
  const { lineId } = await context.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const parsed = patchLineSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Form alanlarını kontrol edin." },
      { status: 422 }
    );
  }

  let inbound: Inbound | undefined;
  if (parsed.data.inbound) {
    if (parsed.data.inbound.action === "forward") {
      const to = toE164(parsed.data.inbound.to);
      if (!to) {
        return NextResponse.json(
          { ok: false, error: "Yönlendirme için geçerli bir telefon numarası girin." },
          { status: 422 }
        );
      }
      inbound = { action: "forward", to };
    } else {
      inbound = { action: "message", text: parsed.data.inbound.text };
    }
  }

  try {
    const line = await santral(auth.firmId).updateLine(lineId, {
      ...(parsed.data.label !== undefined ? { label: parsed.data.label } : {}),
      ...(parsed.data.enabled !== undefined ? { enabled: parsed.data.enabled } : {}),
      ...(inbound ? { inbound } : {}),
    });
    invalidateFirmCache(auth.firmId, "queue");
    return NextResponse.json({ ok: true, line });
  } catch (err) {
    return santralErrorResponse(err);
  }
}

export async function DELETE(_req: Request, context: Ctx) {
  const auth = await requireSantralTenant("settings_manage");
  if (!auth.ok) return auth.response;
  const { lineId } = await context.params;
  try {
    await santral(auth.firmId).removeLine(lineId);
    invalidateFirmCache(auth.firmId, "queue");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return santralErrorResponse(err);
  }
}
