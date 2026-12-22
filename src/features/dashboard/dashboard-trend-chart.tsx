"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { formatCurrency } from "@/lib/utils";
import type { DashboardTrendPoint } from "./types";

interface DashboardTrendChartProps {
  data: DashboardTrendPoint[];
  canViewRevenue: boolean;
  currency: string;
}

export function DashboardTrendChart({
  data,
  canViewRevenue,
  currency,
}: DashboardTrendChartProps) {
  const chartConfig: ChartConfig = canViewRevenue
    ? {
        revenue: {
          label: "Kazanç",
          color: "var(--chart-1)",
        },
        appointments: {
          label: "Randevu",
          color: "var(--chart-2)",
        },
      }
    : {
        appointments: {
          label: "Randevu",
          color: "var(--chart-1)",
        },
      };

  return (
    <ChartContainer config={chartConfig} className="h-[268px] w-full">
      <AreaChart
        data={data}
        margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
      >
        <defs>
          <linearGradient id="dashPrimaryGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.22} />
            <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.01} />
          </linearGradient>
          <linearGradient id="dashSecondaryGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--chart-2)" stopOpacity={0.18} />
            <stop offset="95%" stopColor="var(--chart-2)" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid
          vertical={false}
          stroke="var(--border)"
          strokeDasharray="3 3"
        />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
        />
        {canViewRevenue ? (
          <>
            <YAxis
              yAxisId="revenue"
              tickLine={false}
              axisLine={false}
              width={56}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              tickFormatter={(v) =>
                v >= 1000 ? `${Math.round(v / 100) / 10}b` : String(v)
              }
            />
            <YAxis
              yAxisId="appointments"
              orientation="right"
              tickLine={false}
              axisLine={false}
              width={32}
              allowDecimals={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            />
          </>
        ) : (
          <YAxis
            yAxisId="appointments"
            tickLine={false}
            axisLine={false}
            width={36}
            allowDecimals={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
          />
        )}
        <ChartTooltip
          content={
            <ChartTooltipContent
              formatter={(value, name) => {
                const isRevenue = name === "revenue";
                return (
                  <div className="flex w-full items-center justify-between gap-4">
                    <span className="text-muted-foreground">
                      {isRevenue ? "Kazanç" : "Randevu"}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-foreground">
                      {isRevenue
                        ? formatCurrency(Number(value), currency)
                        : `${value} adet`}
                    </span>
                  </div>
                );
              }}
            />
          }
        />
        {canViewRevenue ? (
          <Area
            yAxisId="revenue"
            type="monotone"
            dataKey="revenue"
            stroke="var(--chart-1)"
            strokeWidth={2}
            fill="url(#dashPrimaryGrad)"
          />
        ) : null}
        <Area
          yAxisId="appointments"
          type="monotone"
          dataKey="appointments"
          stroke={canViewRevenue ? "var(--chart-2)" : "var(--chart-1)"}
          strokeWidth={1.75}
          fill={
            canViewRevenue
              ? "url(#dashSecondaryGrad)"
              : "url(#dashPrimaryGrad)"
          }
        />
      </AreaChart>
    </ChartContainer>
  );
}
