import { NextResponse, type NextRequest } from "next/server";
import { cachedForFirm, santral } from "@/lib/santral/client";
import { requireSantralTenant, santralErrorResponse } from "@/lib/santral/route-auth";
import { todayKeyTR } from "@/lib/santral/scenario";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const auth = await requireSantralTenant(["analytics_view", "settings_manage", "appointments_view_all"]);
  if (!auth.ok) return auth.response;

  const sp = req.nextUrl.searchParams;
  const today = todayKeyTR();
  const date_from = sp.get("date_from") || today;
  const date_to = sp.get("date_to") || today;
  const line_id = sp.get("line_id") || undefined;

  try {
    const scope = `stats:${date_from}:${date_to}:${line_id ?? ""}`;
    const stats = await cachedForFirm(auth.firmId, scope, 10_000, () =>
      santral(auth.firmId).stats({ date_from, date_to, line_id })
    );
    return NextResponse.json({ ok: true, stats });
  } catch (err) {
    return santralErrorResponse(err);
  }
}
