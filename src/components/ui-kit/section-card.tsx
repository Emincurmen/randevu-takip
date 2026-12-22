import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SectionCardProps {
  title?: React.ReactNode;
  description?: React.ReactNode;
  icon?: LucideIcon;
  action?: React.ReactNode;
  headerBorder?: boolean;
  bodyClassName?: string;
  footer?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export function SectionCard({
  title,
  description,
  icon: Icon,
  action,
  headerBorder = true,
  bodyClassName,
  footer,
  className,
  children,
}: SectionCardProps) {
  const hasHeader = Boolean(title || description || action);
  return (
    <section
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xs dark:shadow-none",
        className
      )}
    >
      {hasHeader ? (
        <div
          className={cn(
            "flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between",
            headerBorder && "border-b border-border/70"
          )}
        >
          <div className="min-w-0 space-y-0.5">
            {title ? (
              <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
                {Icon ? (
                  <Icon className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                ) : null}
                <span className="truncate">{title}</span>
              </h2>
            ) : null}
            {description ? (
              <p className="text-xs text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {action ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {action}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className={cn("flex-1 p-5", bodyClassName)}>{children}</div>

      {footer ? (
        <div className="border-t border-border/70 bg-muted/25 px-5 py-3">
          {footer}
        </div>
      ) : null}
    </section>
  );
}
