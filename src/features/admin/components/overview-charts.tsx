"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";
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
import { formatCurrency } from "@/lib/utils";

export interface MonthlyMetricPoint {
  month: string;
  revenue: number;
  newTenants: number;
}

export interface PlanDistributionPoint {
  planCode: string;
  planName: string;
  count: number;
  fill: string;
}

const monthlyConfig = {
  revenue: {
    label: "Tahsilat (TRY)",
    color: "var(--chart-1)",
  },
  newTenants: {
    label: "Yeni İşletme",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

interface OverviewChartsProps {
  monthlyData: MonthlyMetricPoint[];
  planDistribution: PlanDistributionPoint[];
}

export function OverviewCharts({
  monthlyData,
  planDistribution,
}: OverviewChartsProps) {
  const planConfig = React.useMemo(() => {
    const cfg: ChartConfig = {};
    for (const item of planDistribution) {
      cfg[item.planCode] = {
        label: item.planName,
        color: item.fill,
      };
    }
    return cfg;
  }, [planDistribution]);

  const totalSubscriptions = planDistribution.reduce(
    (sum, item) => sum + item.count,
    0
  );

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Son 6 Ay Gelir & Büyüme</CardTitle>
          <CardDescription>
            Tahsil edilen faturalar (TRY) ve aylık yeni işletme kayıtları
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={monthlyConfig} className="h-[270px] w-full">
            <BarChart
              data={monthlyData}
              margin={{ top: 12, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis
                dataKey="month"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              />
              <YAxis
                yAxisId="revenue"
                tickLine={false}
                axisLine={false}
                width={56}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                tickFormatter={(v: number) =>
                  v >= 1000 ? `${Math.round(v / 1000)}b` : String(v)
                }
              />
              <YAxis
                yAxisId="tenants"
                orientation="right"
                tickLine={false}
                axisLine={false}
                width={32}
                allowDecimals={false}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value, name) => {
                      if (name === "revenue") {
                        return (
                          <div className="flex w-full items-center justify-between gap-4">
                            <span className="text-muted-foreground">Tahsilat</span>
                            <span className="font-mono font-medium tabular-nums">
                              {formatCurrency(Number(value))}
                            </span>
                          </div>
                        );
                      }
                      return (
                        <div className="flex w-full items-center justify-between gap-4">
                          <span className="text-muted-foreground">Yeni İşletme</span>
                          <span className="font-mono font-medium tabular-nums">
                            {value}
                          </span>
                        </div>
                      );
                    }}
                  />
                }
              />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar
                yAxisId="revenue"
                dataKey="revenue"
                fill="var(--color-revenue)"
                radius={[6, 6, 0, 0]}
                maxBarSize={36}
              />
              <Bar
                yAxisId="tenants"
                dataKey="newTenants"
                fill="var(--color-newTenants)"
                radius={[6, 6, 0, 0]}
                maxBarSize={24}
              />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Plan Dağılımı</CardTitle>
          <CardDescription>
            Toplam {totalSubscriptions} kayıtlı abonelik
          </CardDescription>
        </CardHeader>
        <CardContent>
          {totalSubscriptions === 0 ? (
            <div className="flex h-[270px] items-center justify-center text-sm text-muted-foreground">
              Henüz abonelik verisi bulunmuyor.
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4">
              <ChartContainer config={planConfig} className="h-[190px] w-full">
                <PieChart>
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        nameKey="planName"
                        formatter={(value, name) => (
                          <div className="flex w-full items-center justify-between gap-4">
                            <span className="text-muted-foreground">{name}</span>
                            <span className="font-mono font-medium tabular-nums">
                              {value} işletme
                            </span>
                          </div>
                        )}
                      />
                    }
                  />
                  <Pie
                    data={planDistribution}
                    dataKey="count"
                    nameKey="planName"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {planDistribution.map((entry) => (
                      <Cell key={entry.planCode} fill={entry.fill} />
                    ))}
                  </Pie>
                </PieChart>
              </ChartContainer>
              <div className="grid w-full gap-2 text-sm">
                {planDistribution.map((item) => {
                  const pct =
                    totalSubscriptions > 0
                      ? Math.round((item.count / totalSubscriptions) * 100)
                      : 0;
                  return (
                    <div
                      key={item.planCode}
                      className="flex items-center justify-between gap-2"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.fill }}
                        />
                        <span className="truncate text-muted-foreground">
                          {item.planName}
                        </span>
                      </div>
                      <span className="shrink-0 font-medium tabular-nums">
                        {item.count} (%{pct})
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
