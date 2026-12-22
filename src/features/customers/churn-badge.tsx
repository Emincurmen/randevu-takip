import { StatusBadge, type StatusTone } from "@/components/ui-kit/status-badge";
import { CHURN_RISK_LABELS_TR, type ChurnRisk } from "@/lib/analytics/churn";

const CHURN_TONES: Record<ChurnRisk, StatusTone> = {
  loyal: "success",
  normal: "info",
  at_risk: "warning",
  lost: "danger",
};

interface ChurnBadgeProps {
  risk: ChurnRisk;
  className?: string;
}

export function ChurnBadge({ risk, className }: ChurnBadgeProps) {
  return (
    <StatusBadge tone={CHURN_TONES[risk]} className={className}>
      {CHURN_RISK_LABELS_TR[risk]}
    </StatusBadge>
  );
}
