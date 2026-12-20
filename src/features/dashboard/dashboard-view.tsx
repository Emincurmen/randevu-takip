"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  HeartPulse,
  MessageCircle,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CustomerFormDialog } from "@/features/customers/customer-form-dialog";
import { cn, formatCurrency, getInitials } from "@/lib/utils";
import { DashboardTrendChart } from "./dashboard-trend-chart";
import type { DashboardData } from "./types";

interface DashboardViewProps {
  data: DashboardData;
  customerLabel: string;
  specialistLabel: string;
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  PENDING: {
    label: "Bekliyor",
    className:
      "bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300",
  },
  CONFIRMED: {
    label: "Onaylandı",
    className:
      "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:text-emerald-300",
  },
};

export function DashboardView({
  data,
  customerLabel,
  specialistLabel,
}: DashboardViewProps) {
  const router = useRouter();
  const [createCustomerOpen, setCreateCustomerOpen] = useState(false);

  const churnItems = [
    {
      key: "loyal",
      label: "Sadık",
      count: data.churn.loyal,
      href: "/customers?churn=loyal",
      dotClass: "bg-emerald-500",
      badgeClass:
        "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    },
    {
      key: "normal",
      label: "Normal",
      count: data.churn.normal,
      href: "/customers?churn=normal",
      dotClass: "bg-sky-500",
      badgeClass: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
    },
    {
      key: "at_risk",
      label: "Riskli",
      count: data.churn.at_risk,
      href: "/customers?churn=at_risk",
      dotClass: "bg-amber-500",
      badgeClass: "bg-amber-500/12 text-amber-800 dark:text-amber-300",
    },
    {
      key: "lost",
      label: "Kayıp",
      count: data.churn.lost,
      href: "/customers?churn=lost",
      dotClass: "bg-rose-500",
      badgeClass: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {data.todayLabel} · {data.businessLabel}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Hoş geldin, {data.firstName}
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {data.canManageCustomers ? (
            <Button
              variant="outline"
              onClick={() => setCreateCustomerOpen(true)}
              className="h-11 gap-2 sm:h-9"
            >
              <UserPlus className="h-4 w-4" />
              Yeni {customerLabel}
            </Button>
          ) : null}
          {data.canCreateAppointment ? (
            <Button asChild className="h-11 gap-2 sm:h-9">
              <Link href="/appointments?new=1">
                <CalendarPlus className="h-4 w-4" />
                Yeni Randevu
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      {/* 4 Modern KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1: Today Appointments */}
        <Card className="p-5 gap-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">
              Bugünkü Randevular
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
              <CalendarDays className="h-4 w-4" />
            </span>
          </div>
          <div className="space-y-1">
            <div className="text-3xl font-bold tracking-tight tabular-nums">
              {data.kpis.todayActiveCount}
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {data.kpis.todayConfirmedCount} onaylı
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                {data.kpis.todayPendingCount} bekliyor
              </span>
            </div>
          </div>
        </Card>

        {/* KPI 2: Revenue (if permitted) OR Completed Appointments */}
        {data.canViewRevenue ? (
          <Card className="p-5 gap-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Son 7 Gün Kazanç
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <Wallet className="h-4 w-4" />
              </span>
            </div>
            <div className="space-y-1">
              <div className="text-3xl font-bold tracking-tight tabular-nums">
                {formatCurrency(data.kpis.weeklyRevenue, data.currency)}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-muted-foreground tabular-nums">
                  Bugün: {formatCurrency(data.kpis.todayRevenue, data.currency)}
                </span>
                {data.kpis.weeklyRevenueDeltaPercent !== null ? (
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium tabular-nums",
                      data.kpis.weeklyRevenueDeltaPercent >= 0
                        ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                        : "bg-rose-500/12 text-rose-700 dark:text-rose-300"
                    )}
                  >
                    {data.kpis.weeklyRevenueDeltaPercent >= 0 ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : (
                      <TrendingDown className="h-3 w-3" />
                    )}
                    {data.kpis.weeklyRevenueDeltaPercent >= 0 ? "+" : ""}
                    %{data.kpis.weeklyRevenueDeltaPercent}
                  </span>
                ) : null}
              </div>
            </div>
          </Card>
        ) : (
          <Card className="p-5 gap-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Bugünkü Tamamlanan
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
              </span>
            </div>
            <div className="space-y-1">
              <div className="text-3xl font-bold tracking-tight tabular-nums">
                {data.kpis.todayCompletedCount}
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                Size atanmış bugün: {data.kpis.myTodayCount} randevu
              </p>
            </div>
          </Card>
        )}

        {/* KPI 3: Pending Confirmations */}
        <Link href="/appointments?tab=today" className="group">
          <Card className="h-full p-5 gap-3 transition-colors group-hover:bg-accent/40">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Teyit Bekleyenler
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
                <BellRing className="h-4 w-4" />
              </span>
            </div>
            <div className="space-y-1">
              <div className="text-3xl font-bold tracking-tight tabular-nums">
                {data.kpis.awaitingConfirmationCount}
              </div>
              <p className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                Günün randevularına git
                <ArrowUpRight className="h-3.5 w-3.5" />
              </p>
            </div>
          </Card>
        </Link>

        {/* KPI 4: Total Active Customers */}
        <Link
          href={data.canViewCustomers ? "/customers" : "#"}
          className="group"
        >
          <Card
            className={cn(
              "h-full p-5 gap-3 transition-colors",
              data.canViewCustomers && "group-hover:bg-accent/40"
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Toplam Aktif {customerLabel}
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400">
                <Users className="h-4 w-4" />
              </span>
            </div>
            <div className="space-y-1">
              <div className="text-3xl font-bold tracking-tight tabular-nums">
                {data.kpis.totalActiveCustomers}
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                Bu ay +{data.kpis.newCustomersThisMonth} yeni kayıt
              </p>
            </div>
          </Card>
        </Link>
      </div>

      {/* Main Bento Grid (2 cols desktop) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 7-Day Trend Chart */}
        <Card className="lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {data.canViewRevenue
                ? "7 Günlük Kazanç & Randevu Trendi"
                : "7 Günlük Randevu Trendi"}
            </CardTitle>
            <CardDescription>
              Son bir haftadaki günlük operasyon performansı
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            <DashboardTrendChart
              data={data.trend}
              canViewRevenue={data.canViewRevenue}
              currency={data.currency}
            />
          </CardContent>
        </Card>

        {/* Upcoming Appointments Feed */}
        <Card className="flex flex-col lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base">Sıradaki Randevular</CardTitle>
              <CardDescription>Bugünün canlı akışı</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild className="gap-1 text-xs">
              <Link href="/appointments?tab=today">
                Tümü
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="flex-1 pt-0">
            {data.upcoming.length === 0 ? (
              <div className="flex h-full min-h-[200px] flex-col items-center justify-center rounded-lg border border-dashed text-center px-4">
                <Clock className="mb-2 h-6 w-6 text-muted-foreground" />
                <p className="text-sm font-medium">
                  Bugün bekleyen sıradaki randevu yok
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Yeni randevular eklendiğinde burada canlı olarak listelenir.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.upcoming.map((item) => {
                  const st = STATUS_BADGE[item.status] ?? {
                    label: item.status,
                    className: "",
                  };
                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 rounded-xl border bg-muted/25 p-3 transition-colors hover:bg-muted/50"
                    >
                      <div className="shrink-0 rounded-lg bg-primary/10 px-2.5 py-1.5 text-center text-primary">
                        <div className="font-mono text-xs font-semibold tabular-nums">
                          {item.startTime}
                        </div>
                        <div className="font-mono text-[10px] opacity-75 tabular-nums">
                          {item.endTime}
                        </div>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {data.canViewCustomers ? (
                            <Link
                              href={`/customers/${item.customerId}`}
                              className="truncate text-sm font-medium text-foreground hover:text-primary"
                            >
                              {item.customerName}
                            </Link>
                          ) : (
                            <span className="truncate text-sm font-medium text-foreground">
                              {item.customerName}
                            </span>
                          )}
                          {item.whatsappSent ? (
                            <MessageCircle className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          ) : null}
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {item.servicesLabel} · {item.staffName}
                        </p>
                      </div>

                      <Badge
                        variant="outline"
                        className={cn("shrink-0 text-[11px]", st.className)}
                      >
                        {st.label}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom 3-Column Grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {/* Confirmation Progress */}
        <Card className="flex flex-col">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Teyit İlerlemesi</CardTitle>
            <CardDescription>Bugünkü randevuların onay dağılımı</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-bold tabular-nums">
                  %{data.confirmation.confirmedPercent}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {data.confirmation.confirmed} / {data.confirmation.total}{" "}
                  onaylı
                </span>
              </div>
              <Progress
                value={data.confirmation.confirmedPercent}
                className="h-2.5 [&>[data-slot=progress-indicator]]:bg-emerald-500"
              />
              <div className="grid grid-cols-3 gap-2 pt-2 text-xs">
                <div className="rounded-lg bg-emerald-500/10 p-2">
                  <div className="text-muted-foreground">Onaylı</div>
                  <div className="font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {data.confirmation.confirmed}
                  </div>
                </div>
                <div className="rounded-lg bg-sky-500/10 p-2">
                  <div className="text-muted-foreground">WA İletildi</div>
                  <div className="font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
                    {data.confirmation.whatsappSentOnly}
                  </div>
                </div>
                <div className="rounded-lg bg-amber-500/12 p-2">
                  <div className="text-muted-foreground">Bekliyor</div>
                  <div className="font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
                    {data.confirmation.pendingNoAction}
                  </div>
                </div>
              </div>
            </div>

            <Button variant="outline" size="sm" asChild className="w-full">
              <Link href="/appointments?tab=today">
                Teyit Merkezine Git
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        {/* Staff Load Today */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              {specialistLabel} Yoğunluğu (Bugün)
            </CardTitle>
            <CardDescription>Aktif randevu sayısı ve toplam süre</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.staffLoad.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Randevu alabilen aktif {specialistLabel.toLocaleLowerCase("tr-TR")}{" "}
                bulunmuyor.
              </p>
            ) : (
              data.staffLoad.slice(0, 6).map((sp) => (
                <div key={sp.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Avatar className="h-7 w-7 shrink-0">
                        <AvatarFallback className="bg-primary/10 text-primary text-[10px] font-semibold">
                          {getInitials(sp.fullName)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="truncate text-sm font-medium">
                        {sp.fullName}
                      </span>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {sp.appointmentCount} randevu · {sp.totalMinutes} dk
                    </span>
                  </div>
                  <Progress value={sp.loadPercent} className="h-1.5" />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Customer Health / Churn Summary */}
        <Card className="md:col-span-2 lg:col-span-1">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <HeartPulse className="h-4 w-4 text-primary" />
              {customerLabel} Sağlığı & Risk
            </CardTitle>
            <CardDescription>
              Canlı ziyaret ritmine göre kayıp riski özeti
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {churnItems.map((item) => {
              const pct =
                data.churn.total > 0
                  ? Math.round((item.count / data.churn.total) * 100)
                  : 0;
              return (
                <Link
                  key={item.key}
                  href={data.canViewCustomers ? item.href : "#"}
                  className={cn(
                    "flex items-center justify-between rounded-lg border px-3 py-2.5 transition-colors",
                    data.canViewCustomers && "hover:bg-muted/50"
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={cn("h-2.5 w-2.5 rounded-full", item.dotClass)}
                    />
                    <span className="text-sm font-medium">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground tabular-nums">
                      %{pct}
                    </span>
                    <Badge
                      variant="secondary"
                      className={cn(
                        "min-w-9 justify-center font-semibold tabular-nums",
                        item.badgeClass
                      )}
                    >
                      {item.count}
                    </Badge>
                  </div>
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Quick Create Customer Modal */}
      {data.canManageCustomers ? (
        <CustomerFormDialog
          open={createCustomerOpen}
          onOpenChange={setCreateCustomerOpen}
          customerLabel={customerLabel}
          mode="create"
          onSuccess={() => {
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
