import { NextResponse, type NextRequest } from "next/server";
import { santral } from "@/lib/santral/client";
import { requireSantralTenant, santralErrorResponse } from "@/lib/santral/route-auth";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const auth = await requireSantralTenant(["customers_view", "settings_manage", "appointments_view_all"]);
  if (!auth.ok) return auth.response;

  const sp = req.nextUrl.searchParams;
  const phone = sp.get("phone") || undefined;
  const q = sp.get("q") || undefined;
  const limit = sp.get("limit") ? Math.min(200, Number(sp.get("limit")) || 50) : 50;

  try {
    const data = await santral(auth.firmId).contacts({ phone, q, limit });
    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    return santralErrorResponse(err);
  }
}
