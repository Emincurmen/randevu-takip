import { requirePermission, requireTenantUser } from "@/lib/auth/guards";
import { loadDashboardData } from "@/features/dashboard/dashboard-data";
import { DashboardView } from "@/features/dashboard/dashboard-view";

export default async function DashboardPage() {
  const user = await requireTenantUser();
  requirePermission(user, "dashboard_view");

  const data = await loadDashboardData(user);

  return (
    <DashboardView
      data={data}
      customerLabel={user.tenant.terminology.customerLabel}
      specialistLabel={user.tenant.terminology.specialistLabel}
      callModuleEnabled={user.tenant.callModuleEnabled}
    />
  );
}
