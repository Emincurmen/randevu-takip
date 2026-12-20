import { NextResponse, type NextRequest } from "next/server";
import type { PaymentMethod } from "@prisma/client";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/guards";
import { getSessionUser } from "@/lib/auth/session";
import { computeChurnRisk } from "@/lib/analytics/churn";
import { buildPaginationMeta } from "@/lib/pagination";
import {
  addDaysToDateKey,
  getTodayDateKey,
} from "@/lib/scheduling/working-hours";

const PAYMENT_LABELS_TR: Record<PaymentMethod, string> = {
  CASH: "Nakit",
  CARD: "Kart",
  TRANSFER: "Havale / EFT",
  OTHER: "Diğer",
};

type DateRangeKey = "7d" | "30d" | "90d" | "month";

function resolveDateRange(range: DateRangeKey, timezone: string): {
  fromDate: string;
  toDate: string;
} {
  const today = getTodayDateKey(timezone);
  switch (range) {
    case "7d":
      return { fromDate: addDaysToDateKey(today, -6), toDate: today };
    case "90d":
      return { fromDate: addDaysToDateKey(today, -89), toDate: today };
    case "month": {
      const [y, m] = today.split("-");
      return { fromDate: `${y}-${m}-01`, toDate: today };
    }
    case "30d":
    default:
      return { fromDate: addDaysToDateKey(today, -29), toDate: today };
  }
}

function buildDateList(fromDate: string, toDate: string): string[] {
  const dates: string[] = [];
  let cursor = fromDate;
  let guard = 0;
  while (cursor <= toDate && guard < 120) {
    dates.push(cursor);
    cursor = addDaysToDateKey(cursor, 1);
    guard++;
  }
  return dates;
}

function parseSnapshotItems(snapshot: unknown): Array<{ name: string; price: number }> {
  if (!Array.isArray(snapshot)) return [];
  const items: Array<{ name: string; price: number }> = [];
  for (const raw of snapshot) {
    if (!raw || typeof raw !== "object") continue;
    const rec = raw as Record<string, unknown>;
    const name =
      typeof rec.serviceName === "string"
        ? rec.serviceName.trim()
        : typeof rec.name === "string"
          ? rec.name.trim()
          : "";
    if (!name) continue;
    const rawPrice = Number(rec.price ?? rec.amount ?? 0);
    items.push({ name, price: Number.isFinite(rawPrice) ? rawPrice : 0 });
  }
  return items;
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return NextResponse.json(
      { ok: false, error: "Oturum açmanız gerekiyor." },
      { status: 401 }
    );
  }

  const perm = assertPermission(user, "analytics_view");
  if (!perm.ok) {
    return NextResponse.json({ ok: false, error: perm.error }, { status: 403 });
  }

  if (!user.tenant.analyticsEnabled) {
    return NextResponse.json(
      {
        ok: false,
        error: "Analitik modülü mevcut paketinizde aktif değil.",
      },
      { status: 403 }
    );
  }

  const sp = request.nextUrl.searchParams;
  const rawRange = sp.get("range");
  const range: DateRangeKey =
    rawRange === "7d" || rawRange === "30d" || rawRange === "90d" || rawRange === "month"
      ? rawRange
      : "30d";

  const loyalPage = Math.max(1, Number(sp.get("loyalPage") ?? "1") || 1);
  const loyalLimit = Math.min(50, Math.max(1, Number(sp.get("loyalLimit") ?? "10") || 10));
  const riskPage = Math.max(1, Number(sp.get("riskPage") ?? "1") || 1);
  const riskLimit = Math.min(50, Math.max(1, Number(sp.get("riskLimit") ?? "10") || 10));

  const tenantId = user.tenantId;
  const timezone = user.tenant.timezone;
  const { fromDate, toDate } = resolveDateRange(range, timezone);

  // Convert date bounds to UTC Date approximations for Customer.createdAt
  const fromDateObj = new Date(`${fromDate}T00:00:00.000Z`);
  const toDateObj = new Date(`${toDate}T23:59:59.999Z`);

  try {
    const [transactions, staffShares, appointments, customers, newCustomersCount] =
      await Promise.all([
        db.transaction.findMany({
          where: {
            tenantId,
            date: { gte: fromDate, lte: toDate },
          },
          select: {
            id: true,
            customerId: true,
            date: true,
            totalAmount: true,
            paymentMethod: true,
            servicesSnapshot: true,
          },
        }),
        db.transactionStaffShare.findMany({
          where: {
            tenantId,
            transaction: {
              date: { gte: fromDate, lte: toDate },
            },
          },
          select: {
            staffId: true,
            staffName: true,
            amount: true,
            serviceCount: true,
            transactionId: true,
          },
        }),
        db.appointment.findMany({
          where: {
            tenantId,
            date: { gte: fromDate, lte: toDate },
          },
          select: {
            id: true,
            date: true,
            status: true,
            customerId: true,
          },
        }),
        db.customer.findMany({
          where: { tenantId, isArchived: false },
          select: {
            id: true,
            fullName: true,
            visitCount: true,
            totalSpent: true,
            lastVisitAt: true,
            avgDaysBetweenVisits: true,
          },
        }),
        db.customer.count({
          where: {
            tenantId,
            createdAt: { gte: fromDateObj, lte: toDateObj },
          },
        }),
      ]);

    // KPI aggregation
    let totalRevenue = 0;
    const paymentMap = new Map<PaymentMethod, { amount: number; count: number }>();
    const serviceMap = new Map<string, { count: number; revenue: number }>();
    const dailyRevenueMap = new Map<string, number>();
    const txCustomerIds = new Set<string>();

    for (const tx of transactions) {
      const amount = Number(tx.totalAmount);
      totalRevenue += amount;
      txCustomerIds.add(tx.customerId);
      dailyRevenueMap.set(tx.date, (dailyRevenueMap.get(tx.date) ?? 0) + amount);

      const pPrev = paymentMap.get(tx.paymentMethod) ?? { amount: 0, count: 0 };
      paymentMap.set(tx.paymentMethod, {
        amount: pPrev.amount + amount,
        count: pPrev.count + 1,
      });

      const snapshotItems = parseSnapshotItems(tx.servicesSnapshot);
      for (const item of snapshotItems) {
        const sPrev = serviceMap.get(item.name) ?? { count: 0, revenue: 0 };
        serviceMap.set(item.name, {
          count: sPrev.count + 1,
          revenue: sPrev.revenue + item.price,
        });
      }
    }

    const dailyApptMap = new Map<string, number>();
    let cancelledCount = 0;
    let noShowCount = 0;
    let activeCount = 0;
    const repeatVisitCustomerCounts = new Map<string, number>();

    for (const appt of appointments) {
      dailyApptMap.set(appt.date, (dailyApptMap.get(appt.date) ?? 0) + 1);
      if (appt.status === "CANCELLED") cancelledCount++;
      if (appt.status === "NO_SHOW") noShowCount++;
      if (appt.status === "PENDING" || appt.status === "CONFIRMED") activeCount++;
      if (appt.status === "COMPLETED") {
        repeatVisitCustomerCounts.set(
          appt.customerId,
          (repeatVisitCustomerCounts.get(appt.customerId) ?? 0) + 1
        );
      }
    }

    const customerById = new Map(customers.map((c) => [c.id, c]));
    let repeatCustomerCount = 0;
    for (const cid of txCustomerIds) {
      const cust = customerById.get(cid);
      if ((cust?.visitCount ?? 0) >= 2) {
        repeatCustomerCount++;
      }
    }
    const repeatRate =
      txCustomerIds.size > 0
        ? Math.round((repeatCustomerCount / txCustomerIds.size) * 100)
        : 0;

    const completedTransactions = transactions.length;
    const averageBasket =
      completedTransactions > 0
        ? Math.round(totalRevenue / completedTransactions)
        : 0;

    // Daily trend series
    const dateList = buildDateList(fromDate, toDate);
    const dailyTrend = dateList.map((d) => {
      const [, mm, dd] = d.split("-");
      return {
        date: d,
        label: `${dd}.${mm}`,
        revenue: Math.round((dailyRevenueMap.get(d) ?? 0) * 100) / 100,
        appointments: dailyApptMap.get(d) ?? 0,
      };
    });

    // Payment method breakdown
    const paymentBreakdown = (
      ["CASH", "CARD", "TRANSFER", "OTHER"] as PaymentMethod[]
    )
      .map((method) => {
        const entry = paymentMap.get(method) ?? { amount: 0, count: 0 };
        return {
          method,
          label: PAYMENT_LABELS_TR[method],
          amount: Math.round(entry.amount * 100) / 100,
          count: entry.count,
        };
      })
      .filter((p) => p.amount > 0 || p.count > 0);

    // Top services
    const topServices = Array.from(serviceMap.entries())
      .map(([serviceName, stats]) => ({
        serviceName,
        count: stats.count,
        revenue: Math.round(stats.revenue * 100) / 100,
        sharePercent:
          totalRevenue > 0
            ? Math.round((stats.revenue / totalRevenue) * 1000) / 10
            : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 15);

    // Staff Performance directly from TransactionStaffShare (cross-staff accurate!)
    const staffMap = new Map<
      string,
      {
        staffId: string;
        staffName: string;
        revenue: number;
        serviceCount: number;
        txIds: Set<string>;
      }
    >();
    for (const share of staffShares) {
      const prev = staffMap.get(share.staffId) ?? {
        staffId: share.staffId,
        staffName: share.staffName,
        revenue: 0,
        serviceCount: 0,
        txIds: new Set<string>(),
      };
      prev.revenue += Number(share.amount);
      prev.serviceCount += share.serviceCount;
      prev.txIds.add(share.transactionId);
      staffMap.set(share.staffId, prev);
    }

    const totalStaffRevenue = Array.from(staffMap.values()).reduce(
      (sum, s) => sum + s.revenue,
      0
    );

    const staffPerformance = Array.from(staffMap.values())
      .map((s) => ({
        staffId: s.staffId,
        staffName: s.staffName,
        revenue: Math.round(s.revenue * 100) / 100,
        serviceCount: s.serviceCount,
        transactionCount: s.txIds.size,
        sharePercent:
          totalStaffRevenue > 0
            ? Math.round((s.revenue / totalStaffRevenue) * 1000) / 10
            : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue);

    // Live churn risk lists (loyal + at_risk/lost)
    const loyalAll: Array<{
      id: string;
      fullName: string;
      visitCount: number;
      totalSpent: number;
      lastVisitAt: string | null;
      daysSinceLastVisit: number | null;
      risk: "loyal";
    }> = [];

    const atRiskAll: Array<{
      id: string;
      fullName: string;
      visitCount: number;
      totalSpent: number;
      lastVisitAt: string | null;
      daysSinceLastVisit: number | null;
      avgDaysBetweenVisits: number | null;
      risk: "at_risk" | "lost";
    }> = [];

    for (const cust of customers) {
      const { risk, daysSinceLastVisit } = computeChurnRisk(cust, timezone);
      if (risk === "loyal") {
        loyalAll.push({
          id: cust.id,
          fullName: cust.fullName,
          visitCount: cust.visitCount,
          totalSpent: Number(cust.totalSpent),
          lastVisitAt: cust.lastVisitAt?.toISOString() ?? null,
          daysSinceLastVisit,
          risk: "loyal",
        });
      } else if (risk === "at_risk" || risk === "lost") {
        atRiskAll.push({
          id: cust.id,
          fullName: cust.fullName,
          visitCount: cust.visitCount,
          totalSpent: Number(cust.totalSpent),
          lastVisitAt: cust.lastVisitAt?.toISOString() ?? null,
          daysSinceLastVisit,
          avgDaysBetweenVisits: cust.avgDaysBetweenVisits,
          risk,
        });
      }
    }

    loyalAll.sort((a, b) => b.totalSpent - a.totalSpent);
    atRiskAll.sort((a, b) => {
      if (a.risk !== b.risk) return a.risk === "lost" ? -1 : 1;
      return (b.daysSinceLastVisit ?? 0) - (a.daysSinceLastVisit ?? 0);
    });

    const loyalMeta = buildPaginationMeta(loyalPage, loyalLimit, loyalAll.length);
    const loyalSlice = loyalAll.slice(
      (loyalMeta.page - 1) * loyalMeta.limit,
      loyalMeta.page * loyalMeta.limit
    );

    const riskMeta = buildPaginationMeta(riskPage, riskLimit, atRiskAll.length);
    const riskSlice = atRiskAll.slice(
      (riskMeta.page - 1) * riskMeta.limit,
      riskMeta.page * riskMeta.limit
    );

    return NextResponse.json({
      ok: true,
      range,
      fromDate,
      toDate,
      kpis: {
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        completedTransactions,
        averageBasket,
        newCustomers: newCustomersCount,
        repeatRate,
        activeAppointments: activeCount,
        cancelledCount,
        noShowCount,
      },
      dailyTrend,
      paymentBreakdown,
      topServices,
      staffPerformance,
      loyalCustomers: {
        ok: true,
        items: loyalSlice,
        pagination: loyalMeta,
      },
      atRiskCustomers: {
        ok: true,
        items: riskSlice,
        pagination: riskMeta,
      },
    });
  } catch (err) {
    console.error("[GET /api/analytics]", err);
    return NextResponse.json(
      { ok: false, error: "Analitik verileri yüklenemedi." },
      { status: 500 }
    );
  }
}
