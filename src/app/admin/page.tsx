import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarClock,
  PhoneCall,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth/guards";
import {
  calculateMrrContribution,
} from "@/lib/schemas/admin";
import { getTodayDateKey } from "@/lib/scheduling/working-hours";
import { BUSINESS_TYPE_LABELS_TR } from "@/lib/terminology";
import { formatCurrency, formatDateShort } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  BillingCycleBadge,
  SubscriptionStatusBadge,
} from "@/features/admin/components/admin-badges";
import {
  OverviewCharts,
  type MonthlyMetricPoint,
  type PlanDistributionPoint,
} from "@/features/admin/components/overview-charts";

export const dynamic = "force-dynamic";

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

const TR_MONTH_SHORT = [
  "Oca",
  "Şub",
  "Mar",
  "Nis",
  "May",
  "Haz",
  "Tem",
  "Ağu",
  "Eyl",
  "Eki",
  "Kas",
  "Ara",
];

function getMonthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function AdminOverviewPage() {
  await requireSuperAdmin();

  const now = new Date();
  const todayDateKey = getTodayDateKey("Europe/Istanbul");
  const fourteenDaysLater = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const sixMonthsStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1)
  );

  const [
    allTenantsCount,
    activeTenantsCount,
    allSubscriptions,
    todayAppointmentsCount,
    recentTenants,
    paidInvoices6m,
    createdTenants6m,
    plans,
  ] = await Promise.all([
    db.tenant.count(),
    db.tenant.count({ where: { isActive: true } }),
    db.tenantSubscription.findMany({
      include: {
        plan: { select: { id: true, code: true, name: true } },
        tenant: { select: { id: true, name: true, slug: true, isActive: true } },
      },
    }),
    db.appointment.count({
      where: {
        date: todayDateKey,
        status: { notIn: ["CANCELLED", "RESCHEDULED"] },
      },
    }),
    db.tenant.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      include: {
        subscription: {
          include: { plan: { select: { name: true } } },
        },
      },
    }),
    db.subscriptionInvoice.findMany({
      where: {
        status: "PAID",
        createdAt: { gte: sixMonthsStart },
      },
      select: {
        amount: true,
        paidAt: true,
        createdAt: true,
      },
    }),
    db.tenant.findMany({
      where: { createdAt: { gte: sixMonthsStart } },
      select: { createdAt: true },
    }),
    db.subscriptionPlan.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, code: true, name: true },
    }),
  ]);

  // Compute MRR & ARR accurately from ACTIVE subscriptions only
  let mrr = 0;
  let trialCount = 0;
  let callModuleActiveCount = 0;
  let pastDueCount = 0;

  const planCounts = new Map<string, number>();
  for (const sub of allSubscriptions) {
    if (sub.status === "ACTIVE") {
      mrr += calculateMrrContribution(sub.priceAmount, sub.billingCycle);
    }
    if (sub.status === "TRIAL") trialCount += 1;
    if (sub.status === "PAST_DUE") pastDueCount += 1;
    if (sub.callModuleEnabled) callModuleActiveCount += 1;
    planCounts.set(sub.plan.code, (planCounts.get(sub.plan.code) ?? 0) + 1);
  }
  const roundedMrr = Math.round(mrr);
  const roundedArr = Math.round(mrr * 12);

  // Upcoming renewals (next 14 days) + overdue / past-due
  const upcomingRenewals = allSubscriptions
    .filter((sub) => {
      if (sub.status === "CANCELLED" || sub.status === "SUSPENDED") return false;
      return sub.status === "PAST_DUE" || sub.endsAt <= fourteenDaysLater;
    })
    .sort((a, b) => a.endsAt.getTime() - b.endsAt.getTime())
    .slice(0, 8);

  // Build last 6 months chart series
  const monthBuckets = new Map<string, MonthlyMetricPoint>();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = getMonthKey(d);
    monthBuckets.set(key, {
      month: `${TR_MONTH_SHORT[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(-2)}`,
      revenue: 0,
      newTenants: 0,
    });
  }

  for (const inv of paidInvoices6m) {
    const refDate = inv.paidAt ?? inv.createdAt;
    const bucket = monthBuckets.get(getMonthKey(refDate));
    if (bucket) bucket.revenue += inv.amount;
  }
  for (const t of createdTenants6m) {
    const bucket = monthBuckets.get(getMonthKey(t.createdAt));
    if (bucket) bucket.newTenants += 1;
  }

  const monthlyData = Array.from(monthBuckets.values());

  const planDistribution: PlanDistributionPoint[] = plans
    .map((p, idx) => ({
      planCode: p.code,
      planName: p.name,
      count: planCounts.get(p.code) ?? 0,
      fill: CHART_COLORS[idx % CHART_COLORS.length],
    }))
    .filter((p) => p.count > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Platform Genel Bakış
          </h2>
          <p className="text-sm text-muted-foreground">
            Tüm işletmelerin abonelik, gelir ve operasyon özet metrikleri
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/admin/billing">Faturalar</Link>
          </Button>
          <Button asChild>
            <Link href="/admin/tenants">
              İşletmeleri Yönet
              <ArrowRight className="ml-1.5 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>

      {/* KPI Cards — zero border-l-4 */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Aktif İşletme
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Building2 className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">
              {activeTenantsCount}
              <span className="ml-1 text-sm font-normal text-muted-foreground">
                / {allTenantsCount}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {trialCount} deneme sürecinde
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Aylık Gelir (MRR)
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Wallet className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">
              {formatCurrency(roundedMrr)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Aktif aboneliklerden hesaplandı
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Yıllık Gelir (ARR)
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <TrendingUp className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">
              {formatCurrency(roundedArr)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">MRR × 12 projeksiyon</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Arama Modülü Aktif
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <PhoneCall className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">
              {callModuleActiveCount}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Sesli onay modülü açık işletme
            </p>
          </CardContent>
        </Card>

        <Card className="sm:col-span-2 lg:col-span-1">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Bugünkü Randevular
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <CalendarClock className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">
              {todayAppointmentsCount}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Tüm işletmeler toplamı
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <OverviewCharts
        monthlyData={monthlyData}
        planDistribution={planDistribution}
      />

      {/* Action Lists */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
            <div>
              <CardTitle className="text-base">
                Yaklaşan Abonelik Yenilemeleri
              </CardTitle>
              <CardDescription>
                Önümüzdeki 14 gün ve gecikmiş ödemeler
              </CardDescription>
            </div>
            {pastDueCount > 0 ? (
              <Badge
                variant="outline"
                className="gap-1 border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              >
                <AlertTriangle className="h-3 w-3" />
                {pastDueCount} Gecikmiş
              </Badge>
            ) : null}
          </CardHeader>
          <CardContent>
            {upcomingRenewals.length === 0 ? (
              <div className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                Yaklaşan veya gecikmiş yenileme bulunmuyor.
              </div>
            ) : (
              <div className="divide-y">
                {upcomingRenewals.map((sub) => {
                  const isOverdue =
                    sub.status === "PAST_DUE" || sub.endsAt < now;
                  return (
                    <div
                      key={sub.id}
                      className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/admin/tenants/${sub.tenant.id}`}
                            className="truncate text-sm font-medium hover:underline"
                          >
                            {sub.tenant.name}
                          </Link>
                          <SubscriptionStatusBadge status={sub.status} />
                          <BillingCycleBadge cycle={sub.billingCycle} />
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {sub.plan.name} •{" "}
                          <span
                            className={
                              isOverdue
                                ? "font-medium text-rose-600 dark:text-rose-400"
                                : ""
                            }
                          >
                            Bitiş: {formatDateShort(sub.endsAt)}
                            {isOverdue ? " (Süresi geçti)" : ""}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-3 sm:justify-end">
                        <span className="text-sm font-semibold tabular-nums">
                          {formatCurrency(sub.priceAmount)}
                        </span>
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/admin/tenants/${sub.tenant.id}`}>
                            Yönet
                          </Link>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
            <div>
              <CardTitle className="text-base">Son Eklenen İşletmeler</CardTitle>
              <CardDescription>
                Platforma en son katılan işletmeler
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/admin/tenants">Tümünü Gör</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {recentTenants.length === 0 ? (
              <div className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                Henüz kayıtlı işletme yok.
              </div>
            ) : (
              <div className="divide-y">
                {recentTenants.map((tenant) => (
                  <div
                    key={tenant.id}
                    className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/admin/tenants/${tenant.id}`}
                          className="truncate text-sm font-medium hover:underline"
                        >
                          {tenant.name}
                        </Link>
                        {!tenant.isActive ? (
                          <Badge variant="destructive" className="text-[10px]">
                            Kapalı
                          </Badge>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {BUSINESS_TYPE_LABELS_TR[tenant.businessType]} •{" "}
                        {tenant.subscription?.plan.name ?? "Plan yok"} •{" "}
                        {formatDateShort(tenant.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 sm:justify-end">
                      {tenant.subscription ? (
                        <SubscriptionStatusBadge
                          status={tenant.subscription.status}
                        />
                      ) : null}
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`/admin/tenants/${tenant.id}`}>Detay</Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
