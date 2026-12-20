import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { TenantsClient } from "@/features/admin/components/tenants-client";

export const dynamic = "force-dynamic";

export default async function AdminTenantsPage() {
  await requireSuperAdmin();

  const plans = await db.subscriptionPlan.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      code: true,
      name: true,
      monthlyPrice: true,
      yearlyPrice: true,
      maxStaff: true,
      maxMonthlyAppointments: true,
      includesCallModule: true,
      includesPublicBooking: true,
      includesAnalytics: true,
      isActive: true,
    },
  });

  return <TenantsClient plans={plans} />;
}
