import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth/guards";
import {
  PlansClient,
  type PlanListItem,
} from "@/features/admin/components/plans-client";

export const dynamic = "force-dynamic";

export default async function AdminPlansPage() {
  await requireSuperAdmin();

  const plans = await db.subscriptionPlan.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: {
      _count: { select: { subscriptions: true } },
    },
  });

  const items: PlanListItem[] = plans.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    description: p.description,
    monthlyPrice: p.monthlyPrice,
    yearlyPrice: p.yearlyPrice,
    maxStaff: p.maxStaff,
    maxMonthlyAppointments: p.maxMonthlyAppointments,
    includesCallModule: p.includesCallModule,
    includesPublicBooking: p.includesPublicBooking,
    includesAnalytics: p.includesAnalytics,
    isActive: p.isActive,
    sortOrder: p.sortOrder,
    subscriptionCount: p._count.subscriptions,
  }));

  return <PlansClient plans={items} />;
}
