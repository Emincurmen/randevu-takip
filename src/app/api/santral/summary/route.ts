import { NextResponse } from "next/server";
import { countPendingCallbacks } from "@/lib/santral/appointment-calls";
import { cachedForFirm, isSantralConfigured, santral } from "@/lib/santral/client";
import { requireSantralTenant } from "@/lib/santral/route-auth";
import { todayKeyTR } from "@/lib/santral/scenario";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireSantralTenant();
  if (!auth.ok) return auth.response;
  const { firmId } = auth;

  const pendingCallbacksCount = await countPendingCallbacks(firmId);

  if (!isSantralConfigured()) {
    return NextResponse.json({
      ok: true,
      available: false,
      pendingCallbacksCount,
    });
  }

  try {
    const today = todayKeyTR();
    const s = santral(firmId);
    const [stats, liveCalls, queue] = await Promise.all([
      cachedForFirm(firmId, `stats:${today}:${today}:`, 10_000, () =>
        s.stats({ date_from: today, date_to: today })
      ),
      cachedForFirm(firmId, "calls:live", 2_000, () =>
        s.calls({ status: "live", limit: 20 })
      ),
      cachedForFirm(firmId, "queue", 6_000, () => s.queue()),
    ]);

    return NextResponse.json({
      ok: true,
      available: true,
      today: {
        calls: stats.totals.calls,
        answered: stats.totals.answered,
        transferred: stats.totals.transferred,
      },
      live: liveCalls.data,
      queue,
      pendingCallbacksCount,
    });
  } catch {
    return NextResponse.json({
      ok: true,
      available: false,
      pendingCallbacksCount,
    });
  }
}
