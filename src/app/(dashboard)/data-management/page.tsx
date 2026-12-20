import { db } from "@/lib/db";
import { requirePermission, requireTenantUser } from "@/lib/auth/guards";
import { getTodayDateKey } from "@/lib/scheduling/working-hours";
import { DataManagementClient } from "@/features/data-management/components/data-management-client";

export const dynamic = "force-dynamic";

export default async function DataManagementPage() {
  const user = await requireTenantUser();
  requirePermission(user, "data_management");

  const tenantId = user.tenantId;
  const todayKey = getTodayDateKey(user.tenant.timezone);

  const [
    customers,
    customerNotes,
    activeAppointments,
    pastAppointments,
    transactions,
    notifications,
    services,
  ] = await Promise.all([
    db.customer.count({ where: { tenantId } }),
    db.customerNote.count({ where: { tenantId } }),
    db.appointment.count({
      where: {
        tenantId,
        date: { gte: todayKey },
        status: { in: ["PENDING", "CONFIRMED"] },
      },
    }),
    db.appointment.count({
      where: {
        tenantId,
        OR: [
          { date: { lt: todayKey } },
          { status: { in: ["COMPLETED", "CANCELLED", "NO_SHOW", "RESCHEDULED"] } },
        ],
      },
    }),
    db.transaction.count({ where: { tenantId } }),
    db.notification.count({ where: { tenantId } }),
    db.service.count({ where: { tenantId } }),
  ]);

  return (
    <DataManagementClient
      tenantName={user.tenant.name}
      initialCounts={{
        customers,
        customerNotes,
        activeAppointments,
        pastAppointments,
        transactions,
        notifications,
        services,
      }}
    />
  );
}
