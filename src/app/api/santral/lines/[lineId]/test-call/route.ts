import { NextResponse } from "next/server";
import { z } from "zod";
import { santral } from "@/lib/santral/client";
import { requireSantralTenant, santralErrorResponse } from "@/lib/santral/route-auth";
import { toE164 } from "@/lib/santral/scenario";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ lineId: string }> };

const testCallSchema = z.object({
  to: z.string().trim().min(7, "Deneme yapılacak telefon numarasını girin."),
});

export async function POST(req: Request, context: Ctx) {
  const auth = await requireSantralTenant("settings_manage");
  if (!auth.ok) return auth.response;
  const { lineId } = await context.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const parsed = testCallSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Telefon numarasını kontrol edin." },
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
    const call = await santral(auth.firmId).testCall(lineId, to);
    return NextResponse.json({ ok: true, call });
  } catch (err) {
    return santralErrorResponse(err);
  }
}
