import { NextResponse } from "next/server";
import { z } from "zod";
import { santral } from "@/lib/santral/client";
import { requireSantralTenant, santralErrorResponse } from "@/lib/santral/route-auth";
import { toE164, type Inbound } from "@/lib/santral/scenario";

export const runtime = "nodejs";

const addLineSchema = z.object({
  label: z.string().trim().max(100).optional(),
  phone_number: z.string().trim().min(7, "Telefon numarası zorunludur."),
  sip_username: z.string().trim().min(1, "SIP kullanıcı adı zorunludur."),
  sip_password: z.string().min(1, "SIP şifresi zorunludur."),
  inbound: z.discriminatedUnion("action", [
    z.object({
      action: z.literal("forward"),
      to: z.string().trim().min(7, "Yönlendirme numarası zorunludur."),
    }),
    z.object({
      action: z.literal("message"),
      text: z.string().trim().min(2, "Okunacak metin zorunludur.").max(600),
    }),
  ]),
});

export async function GET() {
  const auth = await requireSantralTenant(["settings_manage", "analytics_view", "appointments_view_all"]);
  if (!auth.ok) return auth.response;
  try {
    const data = await santral(auth.firmId).lines();
    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    return santralErrorResponse(err);
  }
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

  const parsed = addLineSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Form alanlarını kontrol edin." },
      { status: 422 }
    );
  }

  const phone = toE164(parsed.data.phone_number);
  if (!phone) {
    return NextResponse.json(
      { ok: false, error: "Geçerli bir Türkiye telefon numarası girin (ör. 0850 000 00 01)." },
      { status: 422 }
    );
  }

  let inbound: Inbound;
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

  try {
    // sip_password is forwarded directly to Santral and NEVER stored or logged.
    const line = await santral(auth.firmId).addLine({
      label: parsed.data.label || undefined,
      phone_number: phone,
      sip_username: parsed.data.sip_username,
      sip_password: parsed.data.sip_password,
      inbound,
    });
    return NextResponse.json({ ok: true, line }, { status: 202 });
  } catch (err) {
    return santralErrorResponse(err);
  }
}
