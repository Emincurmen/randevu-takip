import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import { replanCustomerFutureAppointments } from "@/lib/santral/appointment-calls";
import { santral } from "@/lib/santral/client";
import { requireSantralTenant, santralErrorResponse } from "@/lib/santral/route-auth";
import { toE164 } from "@/lib/santral/scenario";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ phone: string }> };

export async function PUT(_req: Request, context: Ctx) {
  const auth = await requireSantralTenant(["customers_manage", "settings_manage"]);
  if (!auth.ok) return auth.response;

  const { phone } = await context.params;
  const e164 = toE164(decodeURIComponent(phone));
  if (!e164) {
    return NextResponse.json({ ok: false, error: "Geçerli bir telefon numarası girin." }, { status: 422 });
  }

  try {
    const contact = await santral(auth.firmId).block(e164);
    const normalized = normalizePhone(e164);
    if (normalized) {
      await db.customer.updateMany({
        where: { tenantId: auth.firmId, phoneNormalized: normalized },
        data: { noCalls: true },
      });
    }
    return NextResponse.json({ ok: true, contact });
  } catch (err) {
    return santralErrorResponse(err);
  }
}

export async function DELETE(_req: Request, context: Ctx) {
  const auth = await requireSantralTenant(["customers_manage", "settings_manage"]);
  if (!auth.ok) return auth.response;

  const { phone } = await context.params;
  const e164 = toE164(decodeURIComponent(phone));
  if (!e164) {
    return NextResponse.json({ ok: false, error: "Geçerli bir telefon numarası girin." }, { status: 422 });
  }

  try {
    await santral(auth.firmId).unblock(e164);
    const normalized = normalizePhone(e164);
    if (normalized) {
      const custs = await db.customer.findMany({
        where: { tenantId: auth.firmId, phoneNormalized: normalized },
        select: { id: true },
      });
      await db.customer.updateMany({
        where: { tenantId: auth.firmId, phoneNormalized: normalized },
        data: { noCalls: false },
      });
      for (const c of custs) {
        void replanCustomerFutureAppointments(auth.firmId, c.id);
      }
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return santralErrorResponse(err);
  }
}
