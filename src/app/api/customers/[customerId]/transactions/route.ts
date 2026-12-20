import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { assertPermission } from "@/lib/auth/guards";
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination";
import { summarizeServiceNames } from "@/lib/utils";
import type { CustomerTransactionItem } from "@/features/customers/types";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ customerId: string }> }
) {
  const user = await getSessionUser();
  const guard = assertPermission(user, "customers_view");
  if (!guard.ok) {
    return NextResponse.json({ ok: false, error: guard.error }, { status: user ? 403 : 401 });
  }
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return NextResponse.json({ ok: false, error: "İşletme oturumu bulunamadı." }, { status: 401 });
  }

  const { customerId } = await context.params;
  const { page, limit } = parsePaginationParams(request.nextUrl.searchParams);

  try {
    const customer = await db.customer.findFirst({
      where: { id: customerId, tenantId: user.tenantId },
      select: { id: true },
    });
    if (!customer) {
      return NextResponse.json({ ok: false, error: "Müşteri bulunamadı." }, { status: 404 });
    }

    const where = { tenantId: user.tenantId, customerId: customer.id };
    const [total, rows] = await Promise.all([
      db.transaction.count({ where }),
      db.transaction.findMany({
        where,
        include: { staffShares: true },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const pagination = buildPaginationMeta(page, limit, total);
    const items: CustomerTransactionItem[] = rows.map((t) => ({
      id: t.id,
      groupId: t.groupId,
      date: t.date,
      servicesLabel: summarizeServiceNames(t.servicesSnapshot),
      totalAmount: Number(t.totalAmount),
      paymentMethod: t.paymentMethod,
      createdAt: t.createdAt.toISOString(),
      staffShares: t.staffShares.map((s) => ({
        id: s.id,
        staffId: s.staffId,
        staffName: s.staffName,
        amount: Number(s.amount),
        serviceCount: s.serviceCount,
      })),
    }));

    return NextResponse.json({ ok: true, items, pagination });
  } catch (err) {
    console.error("[api/customers/[id]/transactions GET]", err);
    return NextResponse.json(
      { ok: false, error: "İşlem geçmişi yüklenemedi." },
      { status: 500 }
    );
  }
}
