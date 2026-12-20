"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Heart,
  TrendingUp,
  UserPlus,
  Wallet,
} from "lucide-react";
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
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DataTablePagination } from "@/components/data-table-pagination";
import { EmptyState } from "@/components/empty-state";
import { CHURN_RISK_LABELS_TR } from "@/lib/analytics/churn";
import { formatCurrency, formatDateShort } from "@/lib/utils";
import type { AnalyticsRange, AnalyticsResponse } from "../types";

interface AnalyticsClientProps {
  currency: string;
  specialistLabel: string;
  customerLabel: string;
  serviceLabel: string;
}

const RANGE_OPTIONS: Array<{ value: AnalyticsRange; label: string }> = [
  { value: "7d", label: "7 Gün" },
  { value: "30d", label: "30 Gün" },
  { value: "90d", label: "90 Gün" },
  { value: "month", label: "Bu Ay" },
];

const PAYMENT_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
];

const trendChartConfig = {
  revenue: {
    label: "Gelir",
    color: "var(--chart-1)",
  },
  appointments: {
    label: "Randevu",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

const paymentChartConfig = {
  amount: {
    label: "Tutar",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

export function AnalyticsClient({
  currency,
  specialistLabel,
  customerLabel,
  serviceLabel,
}: AnalyticsClientProps) {
  const [range, setRange] = React.useState<AnalyticsRange>("30d");
  const [loyalPage, setLoyalPage] = React.useState(1);
  const [loyalLimit, setLoyalLimit] = React.useState(10);
  const [riskPage, setRiskPage] = React.useState(1);
  const [riskLimit, setRiskLimit] = React.useState(10);
  const [data, setData] = React.useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    const qs = new URLSearchParams({
      range,
      loyalPage: String(loyalPage),
      loyalLimit: String(loyalLimit),
      riskPage: String(riskPage),
      riskLimit: String(riskLimit),
    });

    fetch(`/api/analytics?${qs.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json()) as
          | AnalyticsResponse
          | { ok: false; error: string };
        if (cancelled) return;
        if (!res.ok || !json.ok) {
          const msg = "error" in json ? json.error : "Analitik verileri yüklenemedi.";
          setErrorMsg(msg);
          toast.error(msg);
          return;
        }
        setErrorMsg(null);
        setData(json);
      })
      .catch(() => {
        if (cancelled) return;
        const msg = "Bağlantı hatası oluştu.";
        setErrorMsg(msg);
        toast.error(msg);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [range, loyalPage, loyalLimit, riskPage, riskLimit]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Analitik & Raporlar
          </h1>
          <p className="text-sm text-muted-foreground">
            {data
              ? `${formatDateShort(data.fromDate)} — ${formatDateShort(data.toDate)} dönemi performans özeti`
              : "Gelir, hizmet dağılımı ve uzman performans raporları."}
          </p>
        </div>

        <div className="inline-flex flex-wrap gap-1 rounded-lg border bg-card p-1">
          {RANGE_OPTIONS.map((opt) => (
            <Button
              key={opt.value}
              type="button"
              variant={range === opt.value ? "default" : "ghost"}
              size="sm"
              className="min-h-9 px-3"
              onClick={() => {
                setRange(opt.value);
                setLoyalPage(1);
                setRiskPage(1);
              }}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      {errorMsg && !data ? (
        <EmptyState
          icon={BarChart3}
          title="Raporlar görüntülenemedi"
          description={errorMsg}
        />
      ) : null}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-start justify-between p-5">
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">
                Dönem Kazancı
              </p>
              <p className="text-2xl font-semibold tracking-tight tabular-nums">
                {data ? formatCurrency(data.kpis.totalRevenue, currency) : "—"}
              </p>
              <p className="text-xs text-muted-foreground">
                {data ? `${data.kpis.activeAppointments} aktif randevu` : "Yükleniyor..."}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Wallet className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-start justify-between p-5">
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">
                Tamamlanan İşlem
              </p>
              <p className="text-2xl font-semibold tracking-tight tabular-nums">
                {data ? data.kpis.completedTransactions : "—"}
              </p>
              <p className="text-xs text-muted-foreground">
                {data
                  ? `${data.kpis.cancelledCount} iptal · ${data.kpis.noShowCount} gelmedi`
                  : "Yükleniyor..."}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-start justify-between p-5">
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">
                Ortalama Sepet
              </p>
              <p className="text-2xl font-semibold tracking-tight tabular-nums">
                {data ? formatCurrency(data.kpis.averageBasket, currency) : "—"}
              </p>
              <p className="text-xs text-muted-foreground">
                Tamamlanan işlem başına
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600">
              <TrendingUp className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-start justify-between p-5">
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">
                Yeni {customerLabel} / Tekrar Oranı
              </p>
              <p className="text-2xl font-semibold tracking-tight tabular-nums">
                {data ? `${data.kpis.newCustomers} / %${data.kpis.repeatRate}` : "—"}
              </p>
              <p className="text-xs text-muted-foreground">
                Dönem içi yeni kayıt ve sadakat
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600">
              <UserPlus className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div
        className={`grid gap-6 lg:grid-cols-12 ${loading ? "opacity-70 transition-opacity" : ""}`}
      >
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle className="text-base">
              Günlük Gelir & Randevu Trendi
            </CardTitle>
            <CardDescription>
              Seçili dönem içindeki günlük tahsilat ve toplam randevu hacmi.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data && data.dailyTrend.length > 0 ? (
              <ChartContainer
                config={trendChartConfig}
                className="h-[290px] w-full"
              >
                <ComposedChart data={data.dailyTrend}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                    minTickGap={16}
                  />
                  <YAxis
                    yAxisId="left"
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                    width={58}
                    tickFormatter={(v) =>
                      Number(v) >= 1000
                        ? `${Math.round(Number(v) / 1000)}b`
                        : String(v)
                    }
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                    width={32}
                    allowDecimals={false}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="revenue"
                    fill="var(--color-revenue)"
                    fillOpacity={0.18}
                    stroke="var(--color-revenue)"
                    strokeWidth={2}
                  />
                  <Bar
                    yAxisId="right"
                    dataKey="appointments"
                    fill="var(--color-appointments)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                  />
                </ComposedChart>
              </ChartContainer>
            ) : (
              <div className="flex h-[290px] items-center justify-center text-sm text-muted-foreground">
                Grafik için yeterli veri bulunmuyor.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base">Ödeme Yöntemi Dağılımı</CardTitle>
            <CardDescription>Tahsilatların ödeme türüne göre payı.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {data && data.paymentBreakdown.length > 0 ? (
              <>
                <ChartContainer
                  config={paymentChartConfig}
                  className="mx-auto h-[200px] w-full max-w-[260px]"
                >
                  <PieChart>
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Pie
                      data={data.paymentBreakdown}
                      dataKey="amount"
                      nameKey="label"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={3}
                    >
                      {data.paymentBreakdown.map((entry, idx) => (
                        <Cell
                          key={entry.method}
                          fill={PAYMENT_COLORS[idx % PAYMENT_COLORS.length]}
                        />
                      ))}
                    </Pie>
                  </PieChart>
                </ChartContainer>
                <div className="space-y-2">
                  {data.paymentBreakdown.map((p, idx) => (
                    <div
                      key={p.method}
                      className="flex items-center justify-between text-sm"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor:
                              PAYMENT_COLORS[idx % PAYMENT_COLORS.length],
                          }}
                        />
                        <span>{p.label}</span>
                        <span className="text-xs text-muted-foreground">
                          ({p.count})
                        </span>
                      </div>
                      <span className="font-medium tabular-nums">
                        {formatCurrency(p.amount, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex h-[260px] items-center justify-center text-sm text-muted-foreground">
                Seçili dönemde ödeme kaydı yok.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Top Services & Staff Performance (TransactionStaffShare!) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="h-4 w-4 text-primary" />
              En Çok Yapılan {serviceLabel}ler
            </CardTitle>
            <CardDescription>
              İşlem kayıtlarından (snapshot) derlenen gelir ve adet sıralaması.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {data && data.topServices.length > 0 ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{serviceLabel}</TableHead>
                      <TableHead className="text-right">Adet</TableHead>
                      <TableHead className="text-right">Gelir</TableHead>
                      <TableHead className="hidden w-28 sm:table-cell">Pay</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.topServices.map((svc) => (
                      <TableRow key={svc.serviceName}>
                        <TableCell className="font-medium">
                          {svc.serviceName}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {svc.count}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatCurrency(svc.revenue, currency)}
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          <div className="flex items-center gap-2">
                            <Progress
                              value={Math.min(100, svc.sharePercent)}
                              className="h-1.5"
                            />
                            <span className="w-9 text-right text-[11px] text-muted-foreground tabular-nums">
                              %{svc.sharePercent}
                            </span>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="p-6 text-center text-sm text-muted-foreground">
                Seçili dönemde tamamlanan {serviceLabel.toLocaleLowerCase("tr-TR")} yok.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="h-4 w-4 text-primary" />
              {specialistLabel} Performansı
            </CardTitle>
            <CardDescription>
              Çoklu uzmanlı randevularda her uzmanın payı{" "}
              <code className="font-mono text-xs">TransactionStaffShare</code>{" "}
              üzerinden birebir hesaplanır.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {data && data.staffPerformance.length > 0 ? (
              <div className="space-y-4">
                <div className="px-4 pt-2">
                  <ChartContainer
                    config={{
                      revenue: { label: "Katkı", color: "var(--chart-1)" },
                    }}
                    className="h-[180px] w-full"
                  >
                    <BarChart
                      data={data.staffPerformance}
                      layout="vertical"
                      margin={{ left: 8, right: 16 }}
                    >
                      <XAxis type="number" hide />
                      <YAxis
                        type="category"
                        dataKey="staffName"
                        tickLine={false}
                        axisLine={false}
                        width={100}
                        fontSize={12}
                      />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Bar
                        dataKey="revenue"
                        fill="var(--chart-1)"
                        radius={[0, 4, 4, 0]}
                        maxBarSize={22}
                      />
                    </BarChart>
                  </ChartContainer>
                </div>
                <div className="overflow-x-auto border-t">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{specialistLabel}</TableHead>
                        <TableHead className="text-right">Hizmet</TableHead>
                        <TableHead className="text-right">İşlem</TableHead>
                        <TableHead className="text-right">Toplam Pay</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.staffPerformance.map((sp) => (
                        <TableRow key={sp.staffId}>
                          <TableCell className="font-medium">
                            {sp.staffName}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {sp.serviceCount}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {sp.transactionCount}
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {formatCurrency(sp.revenue, currency)}
                            <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                              (%{sp.sharePercent})
                            </span>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ) : (
              <div className="p-6 text-center text-sm text-muted-foreground">
                Seçili dönemde {specialistLabel.toLocaleLowerCase("tr-TR")} kazanç
                payı yok.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Paginated Loyal & At-Risk / Lost Customer Lists */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Heart className="h-4 w-4 text-emerald-600" />
              Sadık {customerLabel}ler
            </CardTitle>
            <CardDescription>
              5 ve üzeri ziyaret yapan aktif {customerLabel.toLocaleLowerCase("tr-TR")}{" "}
              listesi.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {data && data.loyalCustomers.items.length > 0 ? (
              <div className="overflow-x-auto border-t">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{customerLabel}</TableHead>
                      <TableHead className="text-right">Ziyaret</TableHead>
                      <TableHead className="text-right">Toplam</TableHead>
                      <TableHead className="hidden sm:table-cell text-right">
                        Son Ziyaret
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.loyalCustomers.items.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell>
                          <Link
                            href={`/customers/${c.id}`}
                            className="font-medium hover:text-primary hover:underline"
                          >
                            {c.fullName}
                          </Link>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {c.visitCount}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatCurrency(c.totalSpent, currency)}
                        </TableCell>
                        <TableCell className="hidden sm:table-cell text-right text-xs text-muted-foreground tabular-nums">
                          {formatDateShort(c.lastVisitAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="border-t p-6 text-center text-sm text-muted-foreground">
                Henüz sadık {customerLabel.toLocaleLowerCase("tr-TR")} bulunmuyor.
              </div>
            )}
            {data ? (
              <DataTablePagination
                meta={data.loyalCustomers.pagination}
                onPageChange={setLoyalPage}
                onLimitChange={(lim) => {
                  setLoyalLimit(lim);
                  setLoyalPage(1);
                }}
                pageSizeOptions={[5, 10, 20]}
                itemLabel="sadık kayıt"
              />
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Kaybedilme Riski / Kayıp {customerLabel}ler
            </CardTitle>
            <CardDescription>
              Canlı churn analizi ile tespit edilen geri kazanım adayları.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {data && data.atRiskCustomers.items.length > 0 ? (
              <div className="overflow-x-auto border-t">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{customerLabel}</TableHead>
                      <TableHead>Durum</TableHead>
                      <TableHead className="text-right">Geçen Gün</TableHead>
                      <TableHead className="hidden sm:table-cell text-right">
                        Toplam
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.atRiskCustomers.items.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell>
                          <Link
                            href={`/customers/${c.id}`}
                            className="font-medium hover:text-primary hover:underline"
                          >
                            {c.fullName}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              c.risk === "lost" ? "destructive" : "secondary"
                            }
                          >
                            {CHURN_RISK_LABELS_TR[c.risk]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {c.daysSinceLastVisit ?? "—"} gün
                        </TableCell>
                        <TableCell className="hidden sm:table-cell text-right font-medium tabular-nums">
                          {formatCurrency(c.totalSpent, currency)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="border-t p-6 text-center text-sm text-muted-foreground">
                Risk altında veya kayıp {customerLabel.toLocaleLowerCase("tr-TR")}{" "}
                tespit edilmedi.
              </div>
            )}
            {data ? (
              <DataTablePagination
                meta={data.atRiskCustomers.pagination}
                onPageChange={setRiskPage}
                onLimitChange={(lim) => {
                  setRiskLimit(lim);
                  setRiskPage(1);
                }}
                pageSizeOptions={[5, 10, 20]}
                itemLabel="riskli kayıt"
              />
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
