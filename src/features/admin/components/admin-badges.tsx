import type { BillingCycle, InvoiceStatus, SubscriptionStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  BILLING_CYCLE_LABELS_TR,
  INVOICE_STATUS_LABELS_TR,
  SUBSCRIPTION_STATUS_LABELS_TR,
} from "@/lib/schemas/admin";

const SUB_STYLES: Record<SubscriptionStatus, string> = {
  ACTIVE:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  TRIAL: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  PAST_DUE:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  SUSPENDED:
    "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  CANCELLED:
    "border-muted-foreground/25 bg-muted text-muted-foreground",
  EXPIRED:
    "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300",
};

const INV_STYLES: Record<InvoiceStatus, string> = {
  PAID: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  PENDING: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  OVERDUE:
    "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  REFUNDED: "border-muted-foreground/25 bg-muted text-muted-foreground",
};

export function SubscriptionStatusBadge({
  status,
  className,
}: {
  status: SubscriptionStatus;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn("font-medium whitespace-nowrap", SUB_STYLES[status], className)}
    >
      {SUBSCRIPTION_STATUS_LABELS_TR[status]}
    </Badge>
  );
}

export function InvoiceStatusBadge({
  status,
  className,
}: {
  status: InvoiceStatus;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn("font-medium whitespace-nowrap", INV_STYLES[status], className)}
    >
      {INVOICE_STATUS_LABELS_TR[status]}
    </Badge>
  );
}

export function BillingCycleBadge({
  cycle,
  className,
}: {
  cycle: BillingCycle;
  className?: string;
}) {
  return (
    <Badge
      variant="secondary"
      className={cn("font-medium whitespace-nowrap", className)}
    >
      {BILLING_CYCLE_LABELS_TR[cycle]}
    </Badge>
  );
}
