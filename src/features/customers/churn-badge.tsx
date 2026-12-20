import { Badge } from "@/components/ui/badge";
import { CHURN_RISK_LABELS_TR, type ChurnRisk } from "@/lib/analytics/churn";
import { cn } from "@/lib/utils";

const CHURN_STYLES: Record<ChurnRisk, string> = {
  loyal:
    "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:text-emerald-300 dark:bg-emerald-500/20",
  normal:
    "bg-sky-500/12 text-sky-700 border-sky-500/25 dark:text-sky-300 dark:bg-sky-500/20",
  at_risk:
    "bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300 dark:bg-amber-500/20",
  lost:
    "bg-rose-500/12 text-rose-700 border-rose-500/25 dark:text-rose-300 dark:bg-rose-500/20",
};

interface ChurnBadgeProps {
  risk: ChurnRisk;
  className?: string;
}

export function ChurnBadge({ risk, className }: ChurnBadgeProps) {
  return (
    <Badge
      variant="outline"
      className={cn("font-medium", CHURN_STYLES[risk], className)}
    >
      {CHURN_RISK_LABELS_TR[risk]}
    </Badge>
  );
}
