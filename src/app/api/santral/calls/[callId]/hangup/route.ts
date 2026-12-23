import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { publishLive } from "@/lib/live";
import { applyCall } from "@/lib/santral/call-jobs";
import { invalidateFirmCache, santral } from "@/lib/santral/client";
import { requireSantralTenant, santralErrorResponse } from "@/lib/santral/route-auth";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ callId: string }> };

export async function POST(_req: Request, context: Ctx) {
  const auth = await requireSantralTenant([
    "appointments_cancel",
    "appointments_confirm",
    "settings_manage",
  ]);
  if (!auth.ok) return auth.response;
  const { callId } = await context.params;

  try {
    const call = await santral(auth.firmId).hangupCall(callId);
    await db.$transaction((tx) => applyCall(tx, auth.firmId, call));
    invalidateFirmCache(auth.firmId);
    publishLive(auth.firmId, "calls", "appointments");
    return NextResponse.json({ ok: true, call });
  } catch (err) {
    return santralErrorResponse(err);
  }
}
