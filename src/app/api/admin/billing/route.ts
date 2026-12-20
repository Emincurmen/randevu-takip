import { NextRequest, NextResponse } from "next/server";
import type { BillingCycle, InvoiceStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination";
import {
  BILLING_CYCLE_VALUES,
  INVOICE_STATUS_VALUES,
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
    const { page, limit, search } = parsePaginationParams(sp);
    const statusParam = sp.get("status") ?? "all";
    const billingCycleParam = sp.get("billingCycle") ?? "all";
    const tenantIdParam = sp.get("tenantId") ?? "all";

    const where: Prisma.SubscriptionInvoiceWhereInput = {};

    if (search) {
      where.OR = [
        { planName: { contains: search, mode: "insensitive" } },
        { paymentMethod: { contains: search, mode: "insensitive" } },
        { notes: { contains: search, mode: "insensitive" } },
        {
          tenant: {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { slug: { contains: search, mode: "insensitive" } },
            ],
          },
        },
      ];
    }

    if (
      statusParam !== "all" &&
      INVOICE_STATUS_VALUES.includes(statusParam as InvoiceStatus)
    ) {
      where.status = statusParam as InvoiceStatus;
    }

    if (
      billingCycleParam !== "all" &&
      BILLING_CYCLE_VALUES.includes(billingCycleParam as BillingCycle)
    ) {
      where.billingCycle = billingCycleParam as BillingCycle;
    }

    if (tenantIdParam && tenantIdParam !== "all") {
      where.tenantId = tenantIdParam;
    }

    const now = new Date();
    const monthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
    );

    const [total, collectedAgg, pendingAgg, overdueAgg] = await Promise.all([
      db.subscriptionInvoice.count({ where }),
      db.subscriptionInvoice.aggregate({
        where: {
          status: "PAID",
          OR: [
            { paidAt: { gte: monthStart } },
            { paidAt: null, createdAt: { gte: monthStart } },
          ],
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      db.subscriptionInvoice.aggregate({
        where: { status: "PENDING" },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      db.subscriptionInvoice.aggregate({
        where: { status: "OVERDUE" },
        _sum: { amount: true },
        _count: { _all: true },
      }),
    ]);

    const pagination = buildPaginationMeta(page, limit, total);
    const skip = (pagination.page - 1) * pagination.limit;

    const invoices = await db.subscriptionInvoice.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: pagination.limit,
      include: {
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
      },
    });

    const items = invoices.map((inv) => ({
      id: inv.id,
      tenantId: inv.tenantId,
      tenantName: inv.tenant.name,
      tenantSlug: inv.tenant.slug,
      subscriptionId: inv.subscriptionId,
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
    }));

    return NextResponse.json({
      ok: true,
      items,
      pagination,
      summary: {
        collectedThisMonth: collectedAgg._sum.amount ?? 0,
        collectedThisMonthCount: collectedAgg._count._all,
        pendingAmount: pendingAgg._sum.amount ?? 0,
        pendingCount: pendingAgg._count._all,
        overdueAmount: overdueAgg._sum.amount ?? 0,
        overdueCount: overdueAgg._count._all,
      },
    });
  } catch (err) {
    console.error("[api/admin/billing]", err);
    return NextResponse.json(
      { ok: false, error: "Fatura listesi yüklenemedi." },
      { status: 500 }
    );
  }
}
