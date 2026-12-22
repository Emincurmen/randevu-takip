import { NextResponse } from "next/server";
import { santral } from "@/lib/santral/client";
import { requireSantralTenant, santralErrorResponse } from "@/lib/santral/route-auth";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireSantralTenant(["customers_view", "settings_manage", "appointments_view_all"]);
  if (!auth.ok) return auth.response;

  try {
    const data = await santral(auth.firmId).blocklist();
    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    return santralErrorResponse(err);
  }
}
