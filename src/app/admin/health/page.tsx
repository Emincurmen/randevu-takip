import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth/guards";
import {
  HealthClient,
  type HealthSnapshot,
} from "@/features/admin/components/health-client";

export const dynamic = "force-dynamic";

async function loadHealthSnapshot(): Promise<HealthSnapshot> {
  const start = Date.now();
  let dbStatus: "ok" | "error" = "ok";
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    dbStatus = "error";
  }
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
  return {
    ok: dbStatus === "ok",
    dbStatus,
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
  };
}

export default async function AdminHealthPage() {
  await requireSuperAdmin();
  const initial = await loadHealthSnapshot();
  return <HealthClient initial={initial} />;
}
