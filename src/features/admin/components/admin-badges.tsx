import type { BillingCycle, InvoiceStatus, SubscriptionStatus } from "@prisma/client";
import { StatusBadge, type StatusTone } from "@/components/ui-kit/status-badge";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  BILLING_CYCLE_LABELS_TR,
  INVOICE_STATUS_LABELS_TR,
  SUBSCRIPTION_STATUS_LABELS_TR,
} from "@/lib/schemas/admin";

const SUB_TONES: Record<SubscriptionStatus, StatusTone> = {
  ACTIVE: "success",
  TRIAL: "info",
  PAST_DUE: "warning",
  SUSPENDED: "danger",
  CANCELLED: "neutral",
  EXPIRED: "danger",
};

const INV_TONES: Record<InvoiceStatus, StatusTone> = {
  PAID: "success",
  PENDING: "info",
  OVERDUE: "danger",
  REFUNDED: "neutral",
};

export function SubscriptionStatusBadge({
  status,
  className,
}: {
  status: SubscriptionStatus;
  className?: string;
}) {
  return (
    <StatusBadge tone={SUB_TONES[status]} className={className}>
      {SUBSCRIPTION_STATUS_LABELS_TR[status]}
    </StatusBadge>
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
    <StatusBadge tone={INV_TONES[status]} className={className}>
      {INVOICE_STATUS_LABELS_TR[status]}
    </StatusBadge>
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
      className={cn("h-5 rounded-full px-2 text-[11px] font-medium whitespace-nowrap", className)}
    >
      {BILLING_CYCLE_LABELS_TR[cycle]}
    </Badge>
  );
}
