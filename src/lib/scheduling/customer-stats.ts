import type { DbOrTx } from "@/lib/db";
import { diffDaysBetweenDateKeys } from "./working-hours";

/**
 * Recomputes all aggregate stats on Customer directly from persisted Appointments
 * and Transactions so auto-complete reverts, overrides, or reschedules never drift.
 */
export async function recomputeCustomerStats(
  tx: DbOrTx,
  tenantId: string,
  customerId: string
): Promise<void> {
  const [txAgg, appointments] = await Promise.all([
    tx.transaction.aggregate({
      where: { tenantId, customerId },
      _sum: { totalAmount: true },
    }),
    tx.appointment.findMany({
      where: { tenantId, customerId },
      select: {
        groupId: true,
        date: true,
        status: true,
      },
    }),
  ]);

  // Group statuses at AppointmentGroup level so multi-leg visits count once
  const groupMap = new Map<string, { date: string; statuses: Set<string> }>();
  for (const appt of appointments) {
    let entry = groupMap.get(appt.groupId);
    if (!entry) {
      entry = { date: appt.date, statuses: new Set() };
      groupMap.set(appt.groupId, entry);
    }
    entry.statuses.add(appt.status);
  }

  let visitCount = 0;
  let noShowCount = 0;
  let cancelCount = 0;
  const completedDates = new Set<string>();

  for (const g of groupMap.values()) {
    if (g.statuses.has("COMPLETED")) {
      visitCount += 1;
      completedDates.add(g.date);
    } else if (g.statuses.has("NO_SHOW")) {
      noShowCount += 1;
    } else if (g.statuses.has("CANCELLED")) {
      cancelCount += 1;
    }
  }

  const sortedDates = [...completedDates].sort();
  let lastVisitAt: Date | null = null;
  let avgDaysBetweenVisits: number | null = null;

  if (sortedDates.length > 0) {
    const lastKey = sortedDates[sortedDates.length - 1];
    const [y, m, d] = lastKey.split("-").map(Number);
    // Anchor at noon UTC to prevent timezone date shifting
    lastVisitAt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));

    if (sortedDates.length >= 2) {
      let totalSpan = 0;
      for (let i = 1; i < sortedDates.length; i++) {
        totalSpan += Math.max(
          0,
          diffDaysBetweenDateKeys(sortedDates[i - 1], sortedDates[i])
        );
      }
      const intervals = sortedDates.length - 1;
      avgDaysBetweenVisits = Number((totalSpan / intervals).toFixed(1));
    }
  }

  const totalSpent = txAgg._sum.totalAmount ?? 0;

  await tx.customer.update({
    where: { id: customerId },
    data: {
      totalSpent,
      visitCount,
      noShowCount,
      cancelCount,
      lastVisitAt,
      avgDaysBetweenVisits,
    },
  });
}
