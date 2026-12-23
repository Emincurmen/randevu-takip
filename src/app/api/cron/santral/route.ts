import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  cleanupOldSantralEvents,
  pullEvents,
  reconcileCalls,
  retryCancels,
  sendPendingCalls,
} from "@/lib/santral/call-jobs";
import { syncAllCallEnabledFirms } from "@/lib/santral/sync-firm";

export const runtime = "nodejs";

function verifyBearerSecret(authHeader: string | null, secret: string): boolean {
  if (!authHeader || !secret) return false;
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim() ?? "";
  if (!cronSecret) {
    return NextResponse.json(
      { error: "CRON_SECRET yapılandırılmamış." },
      { status: 503 }
    );
  }

  if (!verifyBearerSecret(request.headers.get("authorization"), cronSecret)) {
    return NextResponse.json({ error: "Yetkisiz istek." }, { status: 401 });
  }

  const task = request.nextUrl.searchParams.get("task") ?? "all";
  const result: Record<string, unknown> = { ok: true, task };

  try {
    if (task === "pending" || task === "all") {
      result.pending = await sendPendingCalls();
      result.cancels = await retryCancels();
    }
    if (task === "events" || task === "all") {
      result.events = await pullEvents();
    }
    if (task === "reconcile" || task === "all") {
      result.reconcile = await reconcileCalls();
    }
    if (task === "daily" || task === "all") {
      result.sync = await syncAllCallEnabledFirms();
      result.cleanedEvents = await cleanupOldSantralEvents();
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("[api/cron/santral]", task, err);
    return NextResponse.json(
      { error: "Santral arka plan görevi çalıştırılamadı." },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  return POST(request);
}
