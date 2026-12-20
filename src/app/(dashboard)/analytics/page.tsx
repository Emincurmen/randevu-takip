import { BarChart3 } from "lucide-react";
import { requirePermission, requireTenantUser } from "@/lib/auth/guards";
import { EmptyState } from "@/components/empty-state";
import { AnalyticsClient } from "@/features/analytics/components/analytics-client";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const user = await requireTenantUser();
  requirePermission(user, "analytics_view");

  if (!user.tenant.analyticsEnabled) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Analitik & Raporlar
          </h1>
          <p className="text-sm text-muted-foreground">
            İşletme performans ve gelir raporları.
          </p>
        </div>
        <EmptyState
          icon={BarChart3}
          title="Analitik modülü paketinizde pasif"
          description="Detaylı gelir, uzman performansı ve kayıp riski raporlarına erişmek için paketinizi yükseltebilirsiniz."
        />
      </div>
    );
  }

  return (
    <AnalyticsClient
      currency={user.tenant.currency}
      specialistLabel={user.tenant.terminology.specialistLabel}
      customerLabel={user.tenant.terminology.customerLabel}
      serviceLabel={user.tenant.terminology.serviceLabel}
    />
  );
}
