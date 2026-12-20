import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "Oturum açmanız gerekiyor." },
      { status: 401 }
    );
  }
  if (!session.isSuperAdmin) {
    return NextResponse.json(
      { ok: false, error: "Bu kaynak için Süper Admin yetkisi gerekiyor." },
      { status: 403 }
    );
  }

  const start = Date.now();
  try {
    await db.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - start;

    const [
      tenants,
      users,
      sessions,
      customers,
      appointments,
      transactions,
      notifications,
      activityLogs,
    ] = await Promise.all([
      db.tenant.count(),
      db.user.count(),
      db.session.count({ where: { expiresAt: { gt: new Date() } } }),
      db.customer.count(),
      db.appointment.count(),
      db.transaction.count(),
      db.notification.count(),
      db.activityLog.count(),
    ]);

    const mem = process.memoryUsage();

    return NextResponse.json({
      ok: true,
      dbStatus: "ok",
      dbLatencyMs,
      checkedAt: new Date().toISOString(),
      counts: {
        tenants,
        users,
        sessions,
        customers,
        appointments,
        transactions,
        notifications,
        activityLogs,
      },
      runtime: {
        nodeVersion: process.version,
        platform: process.platform,
        uptimeSeconds: Math.round(process.uptime()),
        rssBytes: mem.rss,
        heapUsedBytes: mem.heapUsed,
        heapTotalBytes: mem.heapTotal,
        externalBytes: mem.external,
      },
    });
  } catch (err) {
    console.error("[api/admin/health]", err);
    return NextResponse.json(
      {
        ok: false,
        dbStatus: "error",
        dbLatencyMs: Date.now() - start,
        error: "Veritabanı bağlantısı kurulamadı.",
      },
      { status: 503 }
    );
  }
}
