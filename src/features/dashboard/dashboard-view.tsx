"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BellRing,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  HeartPulse,
  MessageCircle,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { MetricCard } from "@/components/ui-kit/metric-card";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SectionCard } from "@/components/ui-kit/section-card";
import { StatusBadge, type StatusTone } from "@/components/ui-kit/status-badge";
import { CustomerFormDialog } from "@/features/customers/customer-form-dialog";
import { cn, formatCurrency, getInitials } from "@/lib/utils";
import { DashboardTrendChart } from "./dashboard-trend-chart";
import { DashboardCallSummary } from "./dashboard-call-summary";
import type { DashboardData } from "./types";

interface DashboardViewProps {
  data: DashboardData;
  customerLabel: string;
  specialistLabel: string;
  callModuleEnabled?: boolean;
}

const STATUS_META: Record<string, { label: string; tone: StatusTone }> = {
  PENDING: { label: "Bekliyor", tone: "warning" },
  CONFIRMED: { label: "Onaylandı", tone: "success" },
};

export function DashboardView({
  data,
  customerLabel,
  specialistLabel,
  callModuleEnabled = false,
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
    },
    {
      key: "normal",
      label: "Normal",
      count: data.churn.normal,
      href: "/customers?churn=normal",
      dotClass: "bg-sky-500",
    },
    {
      key: "at_risk",
      label: "Riskli",
      count: data.churn.at_risk,
      href: "/customers?churn=at_risk",
      dotClass: "bg-amber-500",
    },
    {
      key: "lost",
      label: "Kayıp",
      count: data.churn.lost,
      href: "/customers?churn=lost",
      dotClass: "bg-rose-500",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${data.todayLabel} · ${data.businessLabel}`}
        title={`Hoş geldin, ${data.firstName}`}
        actions={
          <>
            {data.canManageCustomers ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCreateCustomerOpen(true)}
                className="h-9 gap-1.5"
              >
                <UserPlus className="h-4 w-4" />
                Yeni {customerLabel}
              </Button>
            ) : null}
            {data.canCreateAppointment ? (
              <Button asChild size="sm" className="h-9 gap-1.5">
                <Link href="/appointments?new=1">
                  <CalendarPlus className="h-4 w-4" />
                  Yeni Randevu
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      {/* Unified Monochrome-Anchored KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Bugünkü Randevular"
          value={data.kpis.todayActiveCount}
          icon={CalendarDays}
          hint={`${data.kpis.todayConfirmedCount} onaylı · ${data.kpis.todayPendingCount} bekliyor`}
        />

        {data.canViewRevenue ? (
          <MetricCard
            label="Son 7 Gün Kazanç"
            value={formatCurrency(data.kpis.weeklyRevenue, data.currency)}
            icon={Wallet}
            hint={`Bugün: ${formatCurrency(data.kpis.todayRevenue, data.currency)}`}
            trend={
              data.kpis.weeklyRevenueDeltaPercent !== null
                ? {
                    label: `${data.kpis.weeklyRevenueDeltaPercent >= 0 ? "+" : ""}%${data.kpis.weeklyRevenueDeltaPercent}`,
                    tone:
                      data.kpis.weeklyRevenueDeltaPercent >= 0
                        ? "positive"
                        : "negative",
                  }
                : undefined
            }
          />
        ) : (
          <MetricCard
            label="Bugünkü Tamamlanan"
            value={data.kpis.todayCompletedCount}
            icon={CheckCircle2}
            hint={`Size atanmış bugün: ${data.kpis.myTodayCount} randevu`}
          />
        )}

        <MetricCard
          label="Teyit Bekleyenler"
          value={data.kpis.awaitingConfirmationCount}
          icon={BellRing}
          hint="Teyit merkezini aç"
          href="/appointments?tab=today"
        />

        <MetricCard
          label={`Aktif ${customerLabel}`}
          value={data.kpis.totalActiveCustomers}
          icon={Users}
          hint={`Bu ay +${data.kpis.newCustomersThisMonth} yeni kayıt`}
          href={data.canViewCustomers ? "/customers" : undefined}
        />
      </div>

      {callModuleEnabled ? <DashboardCallSummary /> : null}

      {/* Main Analytics + Live Feed */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <SectionCard
          title={
            data.canViewRevenue
              ? "7 Günlük Kazanç & Randevu Trendi"
              : "7 Günlük Randevu Trendi"
          }
          description="Son bir haftadaki günlük operasyon performansı"
          className="lg:col-span-7"
          bodyClassName="pt-4"
        >
          <DashboardTrendChart
            data={data.trend}
            canViewRevenue={data.canViewRevenue}
            currency={data.currency}
          />
        </SectionCard>

        <SectionCard
          title="Sıradaki Randevular"
          description="Bugünün canlı akışı"
          className="lg:col-span-5"
          bodyClassName="p-0"
          action={
            <Button variant="ghost" size="sm" asChild className="h-7 gap-1 px-2 text-xs">
              <Link href="/appointments?tab=today">
                Tümü
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          }
        >
          {data.upcoming.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center px-6 py-10 text-center">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-border/80 bg-muted/50 text-muted-foreground">
                <Clock className="h-4 w-4" />
              </div>
              <p className="text-sm font-medium text-foreground">
                Bugün bekleyen sıradaki randevu yok
              </p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                Yeni randevular eklendiğinde burada canlı olarak listelenir.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {data.upcoming.map((item) => {
                const st = STATUS_META[item.status] ?? {
                  label: item.status,
                  tone: "neutral" as StatusTone,
                };
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-3.5 px-5 py-3.5 transition-colors hover:bg-muted/35"
                  >
                    <div className="w-12 shrink-0 text-left font-mono tabular-nums">
                      <div className="text-xs font-semibold text-foreground">
                        {item.startTime}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {item.endTime}
                      </div>
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        {data.canViewCustomers ? (
                          <Link
                            href={`/customers/${item.customerId}`}
                            className="truncate text-sm font-medium text-foreground transition-colors hover:text-primary"
                          >
                            {item.customerName}
                          </Link>
                        ) : (
                          <span className="truncate text-sm font-medium text-foreground">
                            {item.customerName}
                          </span>
                        )}
                        {item.whatsappSent ? (
                          <MessageCircle
                            className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                            aria-label="WhatsApp gönderildi"
                          />
                        ) : null}
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {item.servicesLabel} · {item.staffName}
                      </p>
                    </div>

                    <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Bottom 3-Column Operational Row */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        <SectionCard
          title="Teyit İlerlemesi"
          description="Bugünkü randevuların onay dağılımı"
          footer={
            <Button variant="outline" size="sm" asChild className="w-full">
              <Link href="/appointments?tab=today">
                Teyit Merkezine Git
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          }
        >
          <div className="space-y-4">
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">
                %{data.confirmation.confirmedPercent}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {data.confirmation.confirmed} / {data.confirmation.total} onaylı
              </span>
            </div>

            <Progress
              value={data.confirmation.confirmedPercent}
              className="h-2 [&>[data-slot=progress-indicator]]:bg-primary"
            />

            <div className="grid grid-cols-3 divide-x divide-border rounded-lg border border-border bg-muted/25">
              <div className="px-3 py-2.5">
                <div className="text-[11px] text-muted-foreground">Onaylı</div>
                <div className="mt-0.5 text-base font-semibold text-foreground tabular-nums">
                  {data.confirmation.confirmed}
                </div>
              </div>
              <div className="px-3 py-2.5">
                <div className="text-[11px] text-muted-foreground">WA İletildi</div>
                <div className="mt-0.5 text-base font-semibold text-foreground tabular-nums">
                  {data.confirmation.whatsappSentOnly}
                </div>
              </div>
              <div className="px-3 py-2.5">
                <div className="text-[11px] text-muted-foreground">Bekliyor</div>
                <div className="mt-0.5 text-base font-semibold text-foreground tabular-nums">
                  {data.confirmation.pendingNoAction}
                </div>
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title={`${specialistLabel} Yoğunluğu`}
          description="Bugünkü aktif randevu ve süre dağılımı"
        >
          {data.staffLoad.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Randevu alabilen aktif{" "}
              {specialistLabel.toLocaleLowerCase("tr-TR")} bulunmuyor.
            </p>
          ) : (
            <div className="space-y-3.5">
              {data.staffLoad.slice(0, 6).map((sp) => (
                <div key={sp.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Avatar className="h-6 w-6 shrink-0 border border-border">
                        <AvatarFallback className="bg-muted text-[10px] font-medium text-foreground">
                          {getInitials(sp.fullName)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="truncate text-[13px] font-medium text-foreground">
                        {sp.fullName}
                      </span>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {sp.appointmentCount} kayıt · {sp.totalMinutes} dk
                    </span>
                  </div>
                  <Progress value={sp.loadPercent} className="h-1.5" />
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title={`${customerLabel} Sağlığı & Risk`}
          description="Ziyaret ritmine göre kayıp riski özeti"
          icon={HeartPulse}
          className="md:col-span-2 lg:col-span-1"
          bodyClassName="p-0"
        >
          <div className="divide-y divide-border/60">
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
                    "flex items-center justify-between px-5 py-3.5 transition-colors",
                    data.canViewCustomers && "hover:bg-muted/35"
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={cn("h-2 w-2 rounded-full", item.dotClass)}
                    />
                    <span className="text-[13px] font-medium text-foreground">
                      {item.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span className="text-xs text-muted-foreground">%{pct}</span>
                    <span className="min-w-7 text-right text-sm font-semibold text-foreground">
                      {item.count}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </SectionCard>
      </div>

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
