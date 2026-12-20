import { db } from "@/lib/db";
import type { TenantSessionUser } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/permissions";
import { computeChurnRisk } from "@/lib/analytics/churn";
import {
  addDaysToDateKey,
  getNowDateTimeInTimezone,
} from "@/lib/scheduling/working-hours";
import { formatTurkishDate, summarizeServiceNames } from "@/lib/utils";
import type { DashboardData } from "./types";

function formatDayShortLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return utc.toLocaleDateString("tr-TR", {
    weekday: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export async function loadDashboardData(
  user: TenantSessionUser
): Promise<DashboardData> {
  const { tenant } = user;
  const timezone = tenant.timezone || "Europe/Istanbul";
  const { dateKey: todayKey, timeKey: nowTimeKey } =
    getNowDateTimeInTimezone(timezone);

  const canViewRevenue =
    hasPermission(user, "analytics_view") && tenant.analyticsEnabled;
  const canViewAllAppointments = hasPermission(user, "appointments_view_all");
  const canManageCustomers = hasPermission(user, "customers_manage");
  const canCreateAppointment = hasPermission(user, "appointments_create");
  const canViewCustomers = hasPermission(user, "customers_view");

  const staffScope = canViewAllAppointments ? {} : { staffId: user.id };

  const last7Keys: string[] = [];
  for (let i = 6; i >= 0; i--) {
    last7Keys.push(addDaysToDateKey(todayKey, -i));
  }
  const prev7StartKey = addDaysToDateKey(todayKey, -13);
  const prev7EndKey = addDaysToDateKey(todayKey, -7);

  const monthPrefix = todayKey.slice(0, 7);
  const monthStartDate = new Date(`${monthPrefix}-01T00:00:00.000Z`);

  const [
    todayAppointments,
    myTodayCount,
    awaitingConfirmationCount,
    trendAppointments,
    recentTransactions,
    prevTransactions,
    bookableStaff,
    customersForHealth,
    newCustomersThisMonth,
  ] = await Promise.all([
    db.appointment.findMany({
      where: {
        tenantId: tenant.id,
        date: todayKey,
        status: { notIn: ["CANCELLED", "RESCHEDULED"] },
        ...staffScope,
      },
      select: {
        id: true,
        groupId: true,
        date: true,
        startTime: true,
        endTime: true,
        durationMinutes: true,
        customerId: true,
        customerName: true,
        staffId: true,
        staffName: true,
        servicesSnapshot: true,
        status: true,
        whatsappSentCount: true,
      },
      orderBy: { startTime: "asc" },
    }),
    db.appointment.count({
      where: {
        tenantId: tenant.id,
        date: todayKey,
        staffId: user.id,
        status: { notIn: ["CANCELLED", "RESCHEDULED"] },
      },
    }),
    db.appointment.count({
      where: {
        tenantId: tenant.id,
        date: { gte: todayKey },
        status: "PENDING",
        ...staffScope,
      },
    }),
    db.appointment.findMany({
      where: {
        tenantId: tenant.id,
        date: { gte: last7Keys[0], lte: todayKey },
        status: { notIn: ["CANCELLED", "RESCHEDULED"] },
        ...staffScope,
      },
      select: { date: true },
    }),
    canViewRevenue
      ? db.transaction.findMany({
          where: {
            tenantId: tenant.id,
            date: { gte: last7Keys[0], lte: todayKey },
          },
          select: { date: true, totalAmount: true },
        })
      : Promise.resolve([]),
    canViewRevenue
      ? db.transaction.aggregate({
          where: {
            tenantId: tenant.id,
            date: { gte: prev7StartKey, lte: prev7EndKey },
          },
          _sum: { totalAmount: true },
        })
      : Promise.resolve({ _sum: { totalAmount: null } }),
    db.user.findMany({
      where: { tenantId: tenant.id, isActive: true, isBookable: true },
      select: { id: true, fullName: true },
      orderBy: { fullName: "asc" },
    }),
    db.customer.findMany({
      where: { tenantId: tenant.id, isArchived: false },
      select: {
        lastVisitAt: true,
        avgDaysBetweenVisits: true,
        visitCount: true,
      },
    }),
    db.customer.count({
      where: {
        tenantId: tenant.id,
        isArchived: false,
        createdAt: { gte: monthStartDate },
      },
    }),
  ]);

  const todayActiveCount = todayAppointments.length;
  const todayPendingCount = todayAppointments.filter(
    (a) => a.status === "PENDING"
  ).length;
  const todayConfirmedCount = todayAppointments.filter(
    (a) => a.status === "CONFIRMED"
  ).length;
  const todayCompletedCount = todayAppointments.filter(
    (a) => a.status === "COMPLETED"
  ).length;

  // Confirmation progress (for active non-completed/non-noshow or all active today)
  const confirmableToday = todayAppointments.filter(
    (a) => a.status === "PENDING" || a.status === "CONFIRMED" || a.status === "COMPLETED"
  );
  const confirmedOrDone = confirmableToday.filter(
    (a) => a.status === "CONFIRMED" || a.status === "COMPLETED"
  ).length;
  const whatsappSentOnly = confirmableToday.filter(
    (a) => a.status === "PENDING" && a.whatsappSentCount > 0
  ).length;
  const pendingNoAction = Math.max(
    0,
    confirmableToday.length - confirmedOrDone - whatsappSentOnly
  );
  const confirmedPercent =
    confirmableToday.length > 0
      ? Math.round((confirmedOrDone / confirmableToday.length) * 100)
      : 0;

  // Next 5 upcoming appointments today (or fallback to earliest active if end of day)
  const upcomingFiltered = todayAppointments.filter(
    (a) =>
      (a.status === "PENDING" || a.status === "CONFIRMED") &&
      a.endTime >= nowTimeKey
  );
  const upcomingSource =
    upcomingFiltered.length > 0
      ? upcomingFiltered
      : todayAppointments.filter(
          (a) => a.status === "PENDING" || a.status === "CONFIRMED"
        );
  const upcoming = upcomingSource.slice(0, 5).map((a) => ({
    id: a.id,
    groupId: a.groupId,
    date: a.date,
    startTime: a.startTime,
    endTime: a.endTime,
    customerId: a.customerId,
    customerName: a.customerName,
    staffName: a.staffName,
    servicesLabel: summarizeServiceNames(a.servicesSnapshot),
    status: a.status,
    whatsappSent: a.whatsappSentCount > 0,
  }));

  // 7-day trend
  const apptCountByDate = new Map<string, number>();
  for (const a of trendAppointments) {
    apptCountByDate.set(a.date, (apptCountByDate.get(a.date) ?? 0) + 1);
  }
  const revenueByDate = new Map<string, number>();
  let weeklyRevenue = 0;
  let todayRevenue = 0;
  for (const t of recentTransactions) {
    const val = Number(t.totalAmount);
    weeklyRevenue += val;
    if (t.date === todayKey) todayRevenue += val;
    revenueByDate.set(t.date, (revenueByDate.get(t.date) ?? 0) + val);
  }
  const prev7Revenue = Number(prevTransactions._sum.totalAmount ?? 0);
  const weeklyRevenueDeltaPercent =
    prev7Revenue > 0
      ? Math.round(((weeklyRevenue - prev7Revenue) / prev7Revenue) * 100)
      : null;

  const trend = last7Keys.map((dk) => ({
    dateKey: dk,
    label: formatDayShortLabel(dk),
    appointments: apptCountByDate.get(dk) ?? 0,
    revenue: Math.round(revenueByDate.get(dk) ?? 0),
  }));

  // Staff load today
  const loadMap = new Map<string, { count: number; minutes: number }>();
  for (const a of todayAppointments) {
    const prev = loadMap.get(a.staffId) ?? { count: 0, minutes: 0 };
    loadMap.set(a.staffId, {
      count: prev.count + 1,
      minutes: prev.minutes + a.durationMinutes,
    });
  }
  const maxMinutes = Math.max(
    180,
    ...Array.from(loadMap.values()).map((v) => v.minutes)
  );
  const staffLoad = bookableStaff
    .map((sp) => {
      const entry = loadMap.get(sp.id) ?? { count: 0, minutes: 0 };
      return {
        id: sp.id,
        fullName: sp.fullName,
        appointmentCount: entry.count,
        totalMinutes: entry.minutes,
        loadPercent: Math.min(100, Math.round((entry.minutes / maxMinutes) * 100)),
      };
    })
    .sort((a, b) => b.totalMinutes - a.totalMinutes);

  // Live customer churn health summary
  const churn = {
    loyal: 0,
    normal: 0,
    at_risk: 0,
    lost: 0,
    total: customersForHealth.length,
  };
  for (const c of customersForHealth) {
    const { risk } = computeChurnRisk(c, timezone);
    churn[risk] += 1;
  }

  const firstName = user.fullName.trim().split(/\s+/)[0] || user.fullName;

  return {
    firstName,
    todayKey,
    todayLabel: formatTurkishDate(todayKey),
    businessLabel: tenant.terminology.businessLabel,
    currency: tenant.currency || "TRY",
    canViewRevenue,
    canManageCustomers,
    canCreateAppointment,
    canViewCustomers,
    kpis: {
      todayActiveCount,
      todayPendingCount,
      todayConfirmedCount,
      todayCompletedCount,
      weeklyRevenue,
      weeklyRevenueDeltaPercent,
      todayRevenue,
      myTodayCount,
      awaitingConfirmationCount,
      totalActiveCustomers: customersForHealth.length,
      newCustomersThisMonth,
    },
    trend,
    upcoming,
    confirmation: {
      total: confirmableToday.length,
      confirmed: confirmedOrDone,
      whatsappSentOnly,
      pendingNoAction,
      confirmedPercent,
    },
    staffLoad,
    churn,
  };
}
