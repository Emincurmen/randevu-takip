import * as React from "react";
import { cn } from "@/lib/utils";

export type StatusTone = "neutral" | "success" | "info" | "warning" | "danger";

export interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: StatusTone;
  dot?: boolean;
  dotClassName?: string;
}

const TONE_STYLES: Record<StatusTone, { badge: string; dot: string }> = {
  neutral: {
    badge:
      "border-border bg-muted/50 text-foreground/80 dark:bg-muted/40 dark:text-muted-foreground",
    dot: "bg-muted-foreground/70",
  },
  success: {
    badge:
      "border-emerald-600/20 bg-emerald-500/8 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300",
    dot: "bg-emerald-500",
  },
  info: {
    badge:
      "border-sky-600/20 bg-sky-500/8 text-sky-700 dark:border-sky-400/20 dark:bg-sky-400/10 dark:text-sky-300",
    dot: "bg-sky-500",
  },
  warning: {
    badge:
      "border-amber-600/25 bg-amber-500/10 text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300",
    dot: "bg-amber-500",
  },
  danger: {
    badge:
      "border-rose-600/20 bg-rose-500/8 text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-300",
    dot: "bg-rose-500",
  },
};

export function StatusBadge({
  tone = "neutral",
  dot = true,
  dotClassName,
  className,
  children,
  ...props
}: StatusBadgeProps) {
  const styles = TONE_STYLES[tone];
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1.5 rounded-full border px-2 text-[11px] font-medium whitespace-nowrap tabular-nums",
        styles.badge,
        className
      )}
      {...props}
    >
      {dot ? (
        <span
          className={cn("h-1.5 w-1.5 shrink-0 rounded-full", styles.dot, dotClassName)}
          aria-hidden="true"
        />
      ) : null}
      {children}
    </span>
  );
}
