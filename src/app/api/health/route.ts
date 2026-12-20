import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  const start = Date.now();
  try {
    await db.$queryRaw`SELECT 1`;
    const latencyMs = Date.now() - start;
    return NextResponse.json({
      ok: true,
      db: "ok",
      latencyMs,
      uptimeSeconds: Math.round(process.uptime()),
    });
  } catch (err) {
    console.error("[api/health]", err);
    return NextResponse.json(
      {
        ok: false,
        db: "error",
        latencyMs: Date.now() - start,
        uptimeSeconds: Math.round(process.uptime()),
      },
      { status: 503 }
    );
  }
}
