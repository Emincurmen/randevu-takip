import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { toDateInputValue } from "@/lib/schemas/admin";
import {
  TenantDetailClient,
  type TenantDetailData,
} from "@/features/admin/components/tenant-detail-client";

export const dynamic = "force-dynamic";

export default async function AdminTenantDetailPage({
  params,
}: {
  params: Promise<{ tenantId: string }>;
}) {
  await requireSuperAdmin();
  const { tenantId } = await params;

  const currentMonthPrefix = new Date().toISOString().slice(0, 7);

  const [tenant, plans, activeStaffCount, monthlyApptCount, totalCustomers] =
    await Promise.all([
      db.tenant.findUnique({
        where: { id: tenantId },
        include: {
          subscription: { include: { plan: true } },
          callIntegration: { select: { isEnabled: true, provider: true } },
          users: {
            where: { isSuperAdmin: false },
            orderBy: [{ role: "asc" }, { createdAt: "asc" }],
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
              role: true,
              isActive: true,
              isBookable: true,
              lastLoginAt: true,
              createdAt: true,
            },
          },
          invoices: {
            orderBy: { createdAt: "desc" },
            take: 50,
          },
          activityLogs: {
            orderBy: { createdAt: "desc" },
            take: 50,
          },
        },
      }),
      db.subscriptionPlan.findMany({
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
      }),
      db.user.count({
        where: { tenantId, isSuperAdmin: false, isActive: true },
      }),
      db.appointment.count({
        where: {
          tenantId,
          date: { startsWith: currentMonthPrefix },
          status: { notIn: ["CANCELLED", "RESCHEDULED"] },
        },
      }),
      db.customer.count({
        where: { tenantId, isArchived: false },
      }),
    ]);

  if (!tenant) {
    notFound();
  }

  const data: TenantDetailData = {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    businessType: tenant.businessType,
    phone: tenant.phone,
    email: tenant.email,
    address: tenant.address,
    timezone: tenant.timezone,
    currency: tenant.currency,
    bookingSiteUrl: tenant.bookingSiteUrl,
    allowedOrigins: tenant.allowedOrigins,
    isActive: tenant.isActive,
    suspendedReason: tenant.suspendedReason,
    createdAt: tenant.createdAt.toISOString(),
    callIntegrationEnabled: tenant.callIntegration?.isEnabled ?? false,
    callIntegrationProvider: tenant.callIntegration?.provider ?? "MOCK",
    usage: {
      activeStaff: activeStaffCount,
      monthlyAppointments: monthlyApptCount,
      totalCustomers,
    },
    subscription: tenant.subscription
      ? {
          id: tenant.subscription.id,
          planId: tenant.subscription.planId,
          planName: tenant.subscription.plan.name,
          planMaxStaff: tenant.subscription.plan.maxStaff,
          planMaxMonthlyAppointments:
            tenant.subscription.plan.maxMonthlyAppointments,
          billingCycle: tenant.subscription.billingCycle,
          status: tenant.subscription.status,
          startsAt: toDateInputValue(tenant.subscription.startsAt),
          endsAt: toDateInputValue(tenant.subscription.endsAt),
          priceAmount: tenant.subscription.priceAmount,
          autoRenew: tenant.subscription.autoRenew,
          callModuleEnabled: tenant.subscription.callModuleEnabled,
          publicBookingEnabled: tenant.subscription.publicBookingEnabled,
          analyticsEnabled: tenant.subscription.analyticsEnabled,
          notes: tenant.subscription.notes,
        }
      : null,
    users: tenant.users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      phone: u.phone,
      role: u.role,
      isActive: u.isActive,
      isBookable: u.isBookable,
      lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
      createdAt: u.createdAt.toISOString(),
    })),
    invoices: tenant.invoices.map((inv) => ({
      id: inv.id,
      planName: inv.planName,
      billingCycle: inv.billingCycle,
      amount: inv.amount,
      currency: inv.currency,
      periodStart: inv.periodStart.toISOString(),
      periodEnd: inv.periodEnd.toISOString(),
      status: inv.status,
      paymentMethod: inv.paymentMethod,
      notes: inv.notes,
      paidAt: inv.paidAt ? inv.paidAt.toISOString() : null,
      createdAt: inv.createdAt.toISOString(),
    })),
    logs: tenant.activityLogs.map((l) => ({
      id: l.id,
      actorName: l.actorName,
      actorRole: l.actorRole,
      action: l.action,
      targetLabel: l.targetLabel,
      description: l.description,
      metadata: l.metadata,
      createdAt: l.createdAt.toISOString(),
    })),
  };

  return <TenantDetailClient tenant={data} plans={plans} />;
}
