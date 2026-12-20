import { NextRequest, NextResponse } from "next/server";
import type { BillingCycle, Prisma, SubscriptionStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination";
import {
  BILLING_CYCLE_VALUES,
  SUBSCRIPTION_STATUS_VALUES,
} from "@/lib/schemas/admin";

export async function GET(req: NextRequest) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "Oturum açmanız gerekiyor." },
      { status: 401 }
    );
  }
  if (!session.isSuperAdmin) {
    return NextResponse.json(
      { ok: false, error: "Bu kaynak için Süper Admin yetkisi gerekiyor." },
      { status: 403 }
    );
  }

  try {
    const sp = req.nextUrl.searchParams;
    const { page, limit, search, sortBy, sortDir } = parsePaginationParams(sp);
    const statusParam = sp.get("status") ?? "all";
    const planIdParam = sp.get("planId") ?? "all";
    const billingCycleParam = sp.get("billingCycle") ?? "all";

    const where: Prisma.TenantWhereInput = {};
    const subWhere: Prisma.TenantSubscriptionWhereInput = {};
    let hasSubFilter = false;

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { slug: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } },
      ];
    }

    if (
      statusParam !== "all" &&
      SUBSCRIPTION_STATUS_VALUES.includes(statusParam as SubscriptionStatus)
    ) {
      subWhere.status = statusParam as SubscriptionStatus;
      hasSubFilter = true;
    }

    if (planIdParam && planIdParam !== "all") {
      subWhere.planId = planIdParam;
      hasSubFilter = true;
    }

    if (
      billingCycleParam !== "all" &&
      BILLING_CYCLE_VALUES.includes(billingCycleParam as BillingCycle)
    ) {
      subWhere.billingCycle = billingCycleParam as BillingCycle;
      hasSubFilter = true;
    }

    if (hasSubFilter) {
      where.subscription = { is: subWhere };
    }

    let orderBy: Prisma.TenantOrderByWithRelationInput = { createdAt: "desc" };
    if (sortBy === "name") orderBy = { name: sortDir };
    else if (sortBy === "createdAt") orderBy = { createdAt: sortDir };
    else if (sortBy === "isActive") orderBy = { isActive: sortDir };

    const total = await db.tenant.count({ where });
    const pagination = buildPaginationMeta(page, limit, total);
    const skip = (pagination.page - 1) * pagination.limit;

    const tenants = await db.tenant.findMany({
      where,
      orderBy,
      skip,
      take: pagination.limit,
      include: {
        subscription: {
          include: {
            plan: {
              select: {
                id: true,
                code: true,
                name: true,
                maxStaff: true,
                maxMonthlyAppointments: true,
              },
            },
          },
        },
        _count: {
          select: {
            users: true,
            customers: true,
            appointments: true,
          },
        },
      },
    });

    const items = tenants.map((t) => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
      businessType: t.businessType,
      phone: t.phone,
      email: t.email,
      currency: t.currency,
      isActive: t.isActive,
      suspendedReason: t.suspendedReason,
      createdAt: t.createdAt.toISOString(),
      counts: {
        users: t._count.users,
        customers: t._count.customers,
        appointments: t._count.appointments,
      },
      subscription: t.subscription
        ? {
            id: t.subscription.id,
            planId: t.subscription.planId,
            planCode: t.subscription.plan.code,
            planName: t.subscription.plan.name,
            billingCycle: t.subscription.billingCycle,
            status: t.subscription.status,
            priceAmount: t.subscription.priceAmount,
            startsAt: t.subscription.startsAt.toISOString(),
            endsAt: t.subscription.endsAt.toISOString(),
            autoRenew: t.subscription.autoRenew,
            callModuleEnabled: t.subscription.callModuleEnabled,
            publicBookingEnabled: t.subscription.publicBookingEnabled,
            analyticsEnabled: t.subscription.analyticsEnabled,
          }
        : null,
    }));

    return NextResponse.json({ ok: true, items, pagination });
  } catch (err) {
    console.error("[api/admin/tenants]", err);
    return NextResponse.json(
      { ok: false, error: "İşletme listesi yüklenemedi." },
      { status: 500 }
    );
  }
}
