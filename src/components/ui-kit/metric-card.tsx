import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type MetricTrendTone = "positive" | "negative" | "neutral";

export interface MetricCardProps {
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
  hint?: React.ReactNode;
  trend?: {
    label: string;
    tone: MetricTrendTone;
  };
  href?: string;
  compact?: boolean;
  className?: string;
}

const TREND_TONE_CLASSES: Record<MetricTrendTone, string> = {
  positive:
    "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300",
  negative:
    "border-rose-500/20 bg-rose-500/10 text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-300",
  neutral:
    "border-border bg-muted/60 text-muted-foreground",
};

/**
 * Corporate minimalist KPI card inspired by shadcn dashboard-01 / Linear / Vercel.
 * Monochrome-anchored surfaces, hairline borders, quiet icon, bold tabular-nums value.
 */
export function MetricCard({
  label,
  value,
  icon: Icon,
  hint,
  trend,
  href,
  compact = false,
  className,
}: MetricCardProps) {
  const cardBody = (
    <div
      className={cn(
        "group relative flex h-full flex-col justify-between rounded-xl border border-border bg-card text-card-foreground shadow-2xs transition-colors dark:shadow-none",
        compact ? "gap-2 p-4" : "gap-3 p-5",
        href && "hover:border-foreground/20 hover:bg-muted/20",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] font-medium text-muted-foreground">
          {label}
        </span>
        <div className="flex shrink-0 items-center gap-1 text-muted-foreground/75">
          {Icon ? <Icon className="h-4 w-4" strokeWidth={1.7} /> : null}
          {href ? (
            <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
          ) : null}
        </div>
      </div>

      <div className="space-y-1.5">
        <div
          className={cn(
            "font-semibold tracking-tight text-foreground tabular-nums",
            compact ? "text-2xl leading-none" : "text-[1.75rem] leading-none"
          )}
        >
          {value}
        </div>

        {(hint || trend) ? (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {trend ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
                  TREND_TONE_CLASSES[trend.tone]
                )}
              >
                {trend.tone === "positive" ? (
                  <TrendingUp className="h-3 w-3" />
                ) : trend.tone === "negative" ? (
                  <TrendingDown className="h-3 w-3" />
                ) : null}
                {trend.label}
              </span>
            ) : null}
            {hint ? <span className="truncate">{hint}</span> : null}
          </div>
        ) : null}
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl">
        {cardBody}
      </Link>
    );
  }

  return cardBody;
}
