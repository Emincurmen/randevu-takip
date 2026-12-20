import { db } from "@/lib/db";
import { requirePermission, requireTenantUser } from "@/lib/auth/guards";
import { buildPaginationMeta } from "@/lib/pagination";
import { LogsClient } from "@/features/logs/components/logs-client";

export const dynamic = "force-dynamic";

export default async function LogsPage() {
  const user = await requireTenantUser();
  requirePermission(user, "logs_view");

  const tenantId = user.tenantId;
  const limit = 20;

  const [total, logs, actors] = await Promise.all([
    db.activityLog.count({ where: { tenantId } }),
    db.activityLog.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        actorId: true,
        actorName: true,
        actorRole: true,
        action: true,
        targetType: true,
        targetId: true,
        targetLabel: true,
        description: true,
        metadata: true,
        createdAt: true,
      },
    }),
    db.user.findMany({
      where: { tenantId },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true },
    }),
  ]);

  return (
    <LogsClient
      initialItems={logs.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      }))}
      initialPagination={buildPaginationMeta(1, limit, total)}
      actors={actors}
    />
  );
}
