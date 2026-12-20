import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { LogsClient } from "@/features/admin/components/logs-client";

export const dynamic = "force-dynamic";

export default async function AdminLogsPage() {
  await requireSuperAdmin();

  const tenants = await db.tenant.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return <LogsClient tenants={tenants} />;
}
