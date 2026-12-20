import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { runAutoCompleteAllTenants } from "@/lib/scheduling/auto-complete";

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

  const authHeader = request.headers.get("authorization");
  if (!verifyBearerSecret(authHeader, cronSecret)) {
    return NextResponse.json({ error: "Yetkisiz istek." }, { status: 401 });
  }

  try {
    const result = await runAutoCompleteAllTenants();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[api/cron/auto-complete]", err);
    return NextResponse.json(
      { error: "Otomatik tamamlama çalıştırılamadı." },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  return POST(request);
}
