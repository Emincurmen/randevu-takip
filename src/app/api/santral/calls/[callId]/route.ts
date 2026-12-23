import { NextResponse } from "next/server";
import { cachedForFirm, santral } from "@/lib/santral/client";
import { requireSantralTenant, santralErrorResponse } from "@/lib/santral/route-auth";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ callId: string }> };

export async function GET(_req: Request, context: Ctx) {
  const auth = await requireSantralTenant([
    "appointments_view_all",
    "appointments_confirm",
    "analytics_view",
    "settings_manage",
    "customers_view",
  ]);
  if (!auth.ok) return auth.response;
  const { callId } = await context.params;

  try {
    // Session-scoped firmId guarantees another firm's callId returns 404 NOT_FOUND.
    const call = await cachedForFirm(auth.firmId, `call:${callId}`, 800, () =>
      santral(auth.firmId).call(callId)
    );
    return NextResponse.json({ ok: true, call });
  } catch (err) {
    return santralErrorResponse(err);
  }
}
