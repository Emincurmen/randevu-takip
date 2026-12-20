import {
  diffDaysBetweenDateKeys,
  getTodayDateKey,
} from "@/lib/scheduling/working-hours";

export type ChurnRisk = "loyal" | "normal" | "at_risk" | "lost";

export interface ChurnCustomerInput {
  lastVisitAt: Date | string | null | undefined;
  avgDaysBetweenVisits?: number | null;
  visitCount?: number | null;
}

export const CHURN_RISK_LABELS_TR: Record<ChurnRisk, string> = {
  loyal: "Sadık",
  normal: "Normal",
  at_risk: "Risk Altında",
  lost: "Kayıp",
};

/**
 * Live (read-time) churn risk calculation using the tenant's timezone.
 */
export function computeChurnRisk(
  customer: ChurnCustomerInput,
  timezone = "Europe/Istanbul"
): { risk: ChurnRisk; daysSinceLastVisit: number | null } {
  if (!customer.lastVisitAt) {
    return { risk: "normal", daysSinceLastVisit: null };
  }

  const lastDate =
    customer.lastVisitAt instanceof Date
      ? customer.lastVisitAt
      : new Date(customer.lastVisitAt);
  if (Number.isNaN(lastDate.getTime())) {
    return { risk: "normal", daysSinceLastVisit: null };
  }

  const lastKey = `${lastDate.getUTCFullYear()}-${String(
    lastDate.getUTCMonth() + 1
  ).padStart(2, "0")}-${String(lastDate.getUTCDate()).padStart(2, "0")}`;
  const todayKey = getTodayDateKey(timezone);
  const daysSinceLastVisit = Math.max(0, diffDaysBetweenDateKeys(lastKey, todayKey));

  if (daysSinceLastVisit > 180) {
    return { risk: "lost", daysSinceLastVisit };
  }

  if (
    customer.avgDaysBetweenVisits !== null &&
    customer.avgDaysBetweenVisits !== undefined &&
    customer.avgDaysBetweenVisits > 0 &&
    daysSinceLastVisit > customer.avgDaysBetweenVisits * 1.5
  ) {
    return { risk: "at_risk", daysSinceLastVisit };
  }

  if ((customer.visitCount ?? 0) >= 5) {
    return { risk: "loyal", daysSinceLastVisit };
  }

  return { risk: "normal", daysSinceLastVisit };
}
