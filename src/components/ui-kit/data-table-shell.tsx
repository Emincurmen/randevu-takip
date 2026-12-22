import * as React from "react";
import { cn } from "@/lib/utils";

export interface DataTableShellProps {
  toolbar?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/**
 * Unified enterprise data table wrapper combining toolbar, crisp bordered surface,
 * and pagination footer.
 */
export function DataTableShell({
  toolbar,
  footer,
  className,
  children,
}: DataTableShellProps) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xs dark:shadow-none",
        className
      )}
    >
      {toolbar ? (
        <div className="flex flex-col gap-3 border-b border-border/70 bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          {toolbar}
        </div>
      ) : null}
      <div className="min-w-0">{children}</div>
      {footer}
    </div>
  );
}
