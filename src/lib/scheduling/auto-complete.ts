import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { publishLive } from "@/lib/live";
import { logActivity } from "@/lib/audit";
import { formatCurrency, summarizeServiceNames } from "@/lib/utils";
import { recomputeCustomerStats } from "./customer-stats";
import { getNowDateTimeInTimezone, timeToMinutes } from "./working-hours";

const ADVISORY_LOCK_KEY = 884210;

export interface AutoCompleteResult {
  completedGroups: number;
  tenantsProcessed: number;
}

/**
 * Automatically completes all past PENDING/CONFIRMED appointment groups for a single tenant.
 * Creates one Transaction + staff shares, recomputes customer stats, emits a persistent
 * UNREAD Notification, and writes an ActivityLog entry inside one atomic transaction per group.
 */
export async function runAutoCompleteForTenant(
  tenantId: string
): Promise<number> {
  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    include: { settings: true },
  });
  if (!tenant || !tenant.isActive) return 0;

  const autoEnabled = tenant.settings ? tenant.settings.autoCompleteEnabled : true;
  if (!autoEnabled) return 0;

  const graceMinutes = tenant.settings?.autoCompleteGraceMinutes ?? 0;
  const timezone = tenant.timezone || "Europe/Istanbul";
  const nowInfo = getNowDateTimeInTimezone(timezone);

  // Find candidate groups that still have PENDING or CONFIRMED legs on or before today
  const candidates = await db.appointmentGroup.findMany({
    where: {
      tenantId,
      date: { lte: nowInfo.dateKey },
      appointments: {
        some: {
          status: { in: ["PENDING", "CONFIRMED"] },
        },
      },
    },
    include: {
      appointments: {
        orderBy: { legIndex: "asc" },
      },
    },
    take: 50,
  });

  let completedCount = 0;

  for (const group of candidates) {
    if (group.appointments.length === 0) continue;

    // Only consider active legs (skip already cancelled/rescheduled legs)
    const activeLegs = group.appointments.filter(
      (a) => a.status === "PENDING" || a.status === "CONFIRMED"
    );
    if (activeLegs.length === 0) continue;

    // Every leg must have passed (date + endTime + graceMinutes <= now)
    const allLegsEnded = activeLegs.every((leg) => {
      if (leg.date < nowInfo.dateKey) return true;
      if (leg.date > nowInfo.dateKey) return false;
      const endWithGrace = timeToMinutes(leg.endTime) + graceMinutes;
      return endWithGrace <= nowInfo.totalMinutes;
    });

    if (!allLegsEnded) continue;

    const didComplete = await db.$transaction(async (tx) => {
      const freshLegs = await tx.appointment.findMany({
        where: {
          tenantId,
          groupId: group.id,
          status: { in: ["PENDING", "CONFIRMED"] },
        },
        orderBy: { legIndex: "asc" },
      });

      if (freshLegs.length === 0) return false;

      const now = new Date();
      await tx.appointment.updateMany({
        where: {
          tenantId,
          groupId: group.id,
          status: { in: ["PENDING", "CONFIRMED"] },
        },
        data: {
          status: "COMPLETED",
          autoCompletedAt: now,
        },
      });

      // Prevent duplicate transaction via groupId unique check
      const existingTx = await tx.transaction.findUnique({
        where: { groupId: group.id },
      });

      const allServices: unknown[] = [];
      let totalAmount = 0;
      const shareMap = new Map<
        string,
        { staffName: string; amount: number; serviceCount: number }
      >();

      for (const leg of freshLegs) {
        const legPrice = Number(leg.price);
        totalAmount += legPrice;
        const lines = Array.isArray(leg.servicesSnapshot)
          ? leg.servicesSnapshot
          : [];
        allServices.push(...lines);
        const prev = shareMap.get(leg.staffId) ?? {
          staffName: leg.staffName,
          amount: 0,
          serviceCount: 0,
        };
        prev.amount += legPrice;
        prev.serviceCount += Math.max(1, lines.length);
        shareMap.set(leg.staffId, prev);
      }

      if (!existingTx) {
        const createdTx = await tx.transaction.create({
          data: {
            tenantId,
            customerId: group.customerId,
            groupId: group.id,
            date: group.date,
            servicesSnapshot: allServices as Prisma.InputJsonValue,
            totalAmount,
            paymentMethod: "CASH",
          },
        });

        for (const [staffId, share] of shareMap.entries()) {
          await tx.transactionStaffShare.create({
            data: {
              tenantId,
              transactionId: createdTx.id,
              staffId,
              staffName: share.staffName,
              amount: share.amount,
              serviceCount: share.serviceCount,
            },
          });
        }
      }

      await recomputeCustomerStats(tx, tenantId, group.customerId);

      const firstLeg = freshLegs[0];
      const lastLeg = freshLegs[freshLegs.length - 1];
      const servicesLabel = summarizeServiceNames(allServices);

      await tx.notification.create({
        data: {
          tenantId,
          type: "AUTO_COMPLETED",
          groupId: group.id,
          title: "Randevu otomatik tamamlandı",
          message: `${firstLeg.customerName} (${firstLeg.startTime}–${lastLeg.endTime}) • ${servicesLabel} • ${formatCurrency(totalAmount, tenant.currency)}`,
          metadata: {
            customerId: group.customerId,
            customerName: firstLeg.customerName,
            date: group.date,
            startTime: firstLeg.startTime,
            endTime: lastLeg.endTime,
            totalAmount,
            servicesLabel,
          },
          status: "UNREAD",
        },
      });

      await logActivity(
        {
          tenantId,
          actorId: "system",
          actorName: "Sistem (Otomatik)",
          actorRole: "SYSTEM",
          action: "appointment_auto_completed",
          targetType: "appointment_group",
          targetId: group.id,
          targetLabel: `${firstLeg.customerName} (${group.date} ${firstLeg.startTime})`,
          description: `Süresi dolan randevu otomatik olarak tamamlandı (${formatCurrency(totalAmount, tenant.currency)}).`,
        },
        tx
      );

      return true;
    });

    if (didComplete) completedCount += 1;
  }

  if (completedCount > 0) {
    publishLive(tenantId, "notifications", "appointments");
  }

  return completedCount;
}

/**
 * Runs auto-completion across all active tenants, protected by a PostgreSQL advisory lock
 * so parallel cron / interval triggers never collide.
 */
export async function runAutoCompleteAllTenants(): Promise<AutoCompleteResult> {
  let locked = false;
  try {
    const lockRows = await db.$queryRaw<{ pg_try_advisory_lock: boolean }[]>`
      SELECT pg_try_advisory_lock(${ADVISORY_LOCK_KEY})
    `;
    locked = Boolean(lockRows[0]?.pg_try_advisory_lock);
    if (!locked) {
      return { completedGroups: 0, tenantsProcessed: 0 };
    }

    const tenants = await db.tenant.findMany({
      where: { isActive: true },
      select: { id: true },
    });

    let completedGroups = 0;
    for (const t of tenants) {
      try {
        completedGroups += await runAutoCompleteForTenant(t.id);
      } catch (err) {
        console.error(`[auto-complete] tenant ${t.id} failed:`, err);
      }
    }

    return { completedGroups, tenantsProcessed: tenants.length };
  } catch (err) {
    console.error("[auto-complete] lock/run failed:", err);
    return { completedGroups: 0, tenantsProcessed: 0 };
  } finally {
    if (locked) {
      await db.$queryRaw`SELECT pg_advisory_unlock(${ADVISORY_LOCK_KEY})`.catch(
        () => undefined
      );
    }
  }
}
