import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { countPendingCallbacks } from "@/lib/santral/appointment-calls";
import { requireSantralTenant } from "@/lib/santral/route-auth";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ jobId: string }> };

export async function POST(_req: Request, context: Ctx) {
  const auth = await requireSantralTenant([
    "appointments_confirm",
    "appointments_edit",
    "settings_manage",
  ]);
  if (!auth.ok) return auth.response;

  const { jobId } = await context.params;
  if (!/^\d+$/.test(jobId)) {
    return NextResponse.json({ ok: false, error: "Geçersiz kayıt kimliği." }, { status: 400 });
  }

  const updated = await db.callJob.updateMany({
    where: {
      id: BigInt(jobId),
      firmId: auth.firmId,
      result: { in: ["callback", "reschedule"] },
    },
    data: { handledAt: new Date() },
  });

  if (updated.count === 0) {
    return NextResponse.json({ ok: false, error: "Kayıt bulunamadı." }, { status: 404 });
  }

  const pendingCount = await countPendingCallbacks(auth.firmId);
  return NextResponse.json({ ok: true, pendingCount });
}
