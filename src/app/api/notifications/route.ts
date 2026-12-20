import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { runAutoCompleteForTenant } from "@/lib/scheduling/auto-complete";
import { getTodayDateKey } from "@/lib/scheduling/working-hours";
import { hasPermission } from "@/lib/permissions";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return NextResponse.json(
      { ok: false, error: "Oturum açmanız gerekiyor." },
      { status: 401 }
    );
  }

  try {
    // Lazily trigger tenant-scoped auto-completion safely on poll
    await runAutoCompleteForTenant(user.tenantId).catch((err) => {
      console.error("[api/notifications] auto-complete error:", err);
    });

    const limitParam = Number(request.nextUrl.searchParams.get("limit") ?? "30");
    const limit = Number.isFinite(limitParam)
      ? Math.min(Math.max(1, limitParam), 100)
      : 30;
    const onlyUnread = request.nextUrl.searchParams.get("unread") === "true";

    const [items, unreadCount, pendingCount] = await Promise.all([
      db.notification.findMany({
        where: {
          tenantId: user.tenantId,
          ...(onlyUnread ? { status: "UNREAD" } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: limit,
      }),
      db.notification.count({
        where: { tenantId: user.tenantId, status: "UNREAD" },
      }),
      db.appointmentGroup.count({
        where: {
          tenantId: user.tenantId,
          date: { gte: getTodayDateKey(user.tenant.timezone) },
          appointments: {
            some: {
              status: "PENDING",
              ...(!hasPermission(user, "appointments_view_all")
                ? { staffId: user.id }
                : {}),
            },
          },
        },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      items: items.map((n) => ({
        id: n.id,
        type: n.type,
        groupId: n.groupId,
        title: n.title,
        message: n.message,
        metadata: n.metadata,
        status: n.status,
        resolvedAt: n.resolvedAt?.toISOString() ?? null,
        createdAt: n.createdAt.toISOString(),
      })),
      unreadCount,
      pendingConfirmationsCount: pendingCount,
    });
  } catch (err) {
    console.error("[api/notifications]", err);
    return NextResponse.json(
      { ok: false, error: "Bildirimler yüklenemedi." },
      { status: 500 }
    );
  }
}
