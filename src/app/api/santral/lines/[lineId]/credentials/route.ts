import { NextResponse } from "next/server";
import { z } from "zod";
import { santral } from "@/lib/santral/client";
import { requireSantralTenant, santralErrorResponse } from "@/lib/santral/route-auth";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ lineId: string }> };

const credSchema = z.object({
  sip_username: z.string().trim().min(1, "SIP kullanıcı adı zorunludur."),
  sip_password: z.string().min(1, "SIP şifresi zorunludur."),
});

export async function PUT(req: Request, context: Ctx) {
  const auth = await requireSantralTenant("settings_manage");
  if (!auth.ok) return auth.response;
  const { lineId } = await context.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const parsed = credSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." },
      { status: 422 }
    );
  }

  try {
    // Forwarded directly to Santral; NEVER stored or logged.
    const line = await santral(auth.firmId).updateLineCredentials(lineId, {
      sip_username: parsed.data.sip_username,
      sip_password: parsed.data.sip_password,
    });
    return NextResponse.json({ ok: true, line });
  } catch (err) {
    return santralErrorResponse(err);
  }
}
