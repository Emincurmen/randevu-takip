import { NextResponse, type NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/guards";
import { getSessionUser } from "@/lib/auth/session";
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination";
import { isValidDateKey } from "@/lib/scheduling/working-hours";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return NextResponse.json(
      { ok: false, error: "Oturum açmanız gerekiyor." },
      { status: 401 }
    );
  }

  const perm = assertPermission(user, "logs_view");
  if (!perm.ok) {
    return NextResponse.json({ ok: false, error: perm.error }, { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const { page, limit, search } = parsePaginationParams(sp);
  const action = sp.get("action")?.trim() || "";
  const actorId = sp.get("actorId")?.trim() || "";
  const targetType = sp.get("targetType")?.trim() || "";
  const dateFrom = sp.get("dateFrom")?.trim() || "";
  const dateTo = sp.get("dateTo")?.trim() || "";

  const where: Prisma.ActivityLogWhereInput = {
    tenantId: user.tenantId,
  };

  if (search) {
    where.OR = [
      { description: { contains: search, mode: "insensitive" } },
      { actorName: { contains: search, mode: "insensitive" } },
      { targetLabel: { contains: search, mode: "insensitive" } },
      { action: { contains: search, mode: "insensitive" } },
    ];
  }

  if (action && action !== "all") {
    where.action = action;
  }

  if (actorId && actorId !== "all") {
    where.actorId = actorId;
  }

  if (targetType && targetType !== "all") {
    where.targetType = targetType;
  }

  const createdAtFilter: Prisma.DateTimeFilter = {};
  if (dateFrom && isValidDateKey(dateFrom)) {
    createdAtFilter.gte = new Date(`${dateFrom}T00:00:00.000+03:00`);
  }
  if (dateTo && isValidDateKey(dateTo)) {
    createdAtFilter.lte = new Date(`${dateTo}T23:59:59.999+03:00`);
  }
  if (createdAtFilter.gte || createdAtFilter.lte) {
    where.createdAt = createdAtFilter;
  }

  try {
    const [total, logs] = await Promise.all([
      db.activityLog.count({ where }),
      db.activityLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          actorId: true,
          actorName: true,
          actorRole: true,
          action: true,
          targetType: true,
          targetId: true,
          targetLabel: true,
          description: true,
          metadata: true,
          createdAt: true,
        },
      }),
    ]);

    const pagination = buildPaginationMeta(page, limit, total);

    return NextResponse.json({
      ok: true,
      items: logs.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      })),
      pagination,
    });
  } catch (err) {
    console.error("[GET /api/logs]", err);
    return NextResponse.json(
      { ok: false, error: "Sistem logları yüklenemedi." },
      { status: 500 }
    );
  }
}
