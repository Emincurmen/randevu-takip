// Server-only firm sync helper (Bölüm 6.4).
// Note on minutes: per user business rule, customers buy/track minutes directly on NetGSM.
// Santral API still requires an active PUT S/plan to avoid blocked_reason: "no_plan" (Section 9.2),
// so syncFirm silently registers a generous technical ceiling without exposing any minute/topup UI.
import { db } from "@/lib/db";
import { ensureDefaultScenario } from "./appointment-calls";
import { isSantralConfigured, santral, SantralError } from "./client";
import { isoTR, toE164 } from "./scenario";

// 60,000 min technical ceiling so Santral never blocks calls for internal quota.
const TECHNICAL_PLAN_SECONDS = 3_600_000;

export async function syncFirmByTenantId(
  tenantId: string
): Promise<{ synced: boolean; skipped?: boolean; error?: string }> {
  if (!isSantralConfigured()) {
    return { synced: false, skipped: true, error: "Santral ortam değişkenleri tanımlı değil." };
  }

  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    include: {
      subscription: {
        include: { plan: true },
      },
    },
  });

  if (!tenant) {
    return { synced: false, error: "İşletme bulunamadı." };
  }

  const sub = tenant.subscription;
  if (!sub || !sub.callModuleEnabled) {
    return { synced: false, skipped: true };
  }

  try {
    const s = santral(tenant.id);
    const cur = await s.save({
      name: tenant.name,
      email: tenant.email?.trim() || undefined,
      phone: tenant.phone ? (toE164(tenant.phone) ?? undefined) : undefined,
    });

    await s.savePlan({
      name: sub.plan.name,
      period_start: isoTR(sub.startsAt.getTime()),
      period_end: isoTR(sub.endsAt.getTime()),
      included_seconds: TECHNICAL_PLAN_SECONDS,
      max_lines: 1,
      max_concurrent_calls: 2,
    });

    const active =
      tenant.isActive &&
      (sub.status === "ACTIVE" || sub.status === "TRIAL") &&
      sub.endsAt.getTime() > Date.now();

    if (!active && cur.status === "active") {
      await s.suspend("payment_failed");
    }
    if (
      active &&
      cur.status === "suspended" &&
      cur.suspended_reason === "payment_failed"
    ) {
      await s.resume();
    }

    await ensureDefaultScenario(tenant.id);
    return { synced: true };
  } catch (err) {
    const message =
      err instanceof SantralError
        ? `${err.code}: ${err.message}`
        : "Santral ile eşitleme sırasında bir hata oluştu.";
    console.error("[santral] syncFirmByTenantId", tenantId, message);
    return { synced: false, error: message };
  }
}

export async function syncAllCallEnabledFirms(): Promise<{
  total: number;
  synced: number;
  failed: number;
}> {
  if (!isSantralConfigured()) {
    return { total: 0, synced: 0, failed: 0 };
  }

  const tenants = await db.tenant.findMany({
    where: {
      subscription: {
        callModuleEnabled: true,
      },
    },
    select: { id: true },
  });

  let synced = 0;
  let failed = 0;
  for (const t of tenants) {
    const res = await syncFirmByTenantId(t.id);
    if (res.synced) synced++;
    else if (!res.skipped) failed++;
  }

  return { total: tenants.length, synced, failed };
}
