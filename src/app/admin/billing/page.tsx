import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth/guards";
import {
  BillingClient,
  type BillingTenantOption,
} from "@/features/admin/components/billing-client";

export const dynamic = "force-dynamic";

export default async function AdminBillingPage() {
  await requireSuperAdmin();

  const tenants = await db.tenant.findMany({
    where: { subscription: { isNot: null } },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      currency: true,
      subscription: {
        select: {
          billingCycle: true,
          priceAmount: true,
          plan: { select: { name: true } },
        },
      },
    },
  });

  const tenantOptions: BillingTenantOption[] = tenants
    .filter((t) => t.subscription !== null)
    .map((t) => ({
      id: t.id,
      name: t.name,
      currency: t.currency,
      planName: t.subscription!.plan.name,
      billingCycle: t.subscription!.billingCycle,
      priceAmount: t.subscription!.priceAmount,
    }));

  return <BillingClient tenants={tenantOptions} />;
}
