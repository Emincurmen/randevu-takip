import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import { santral } from "@/lib/santral/client";
import { requireSantralTenant, santralErrorResponse } from "@/lib/santral/route-auth";
import { toE164 } from "@/lib/santral/scenario";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ phone: string }> };

export async function DELETE(_req: Request, context: Ctx) {
  const auth = await requireSantralTenant(["customers_manage", "settings_manage"]);
  if (!auth.ok) return auth.response;

  const { phone } = await context.params;
  const decoded = decodeURIComponent(phone);
  const e164 = toE164(decoded);
  if (!e164) {
    return NextResponse.json({ ok: false, error: "Geçersiz telefon numarası." }, { status: 422 });
  }

  try {
    await santral(auth.firmId).removeContact(e164);
    const normalized = normalizePhone(e164);
    if (normalized) {
      await db.customer.updateMany({
        where: { tenantId: auth.firmId, phoneNormalized: normalized },
        data: { noCalls: true },
      });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return santralErrorResponse(err);
  }
}
