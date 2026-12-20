import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination";

export async function GET(req: NextRequest) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "Oturum açmanız gerekiyor." },
      { status: 401 }
    );
  }
  if (!session.isSuperAdmin) {
    return NextResponse.json(
      { ok: false, error: "Bu kaynak için Süper Admin yetkisi gerekiyor." },
      { status: 403 }
    );
  }

  try {
    const sp = req.nextUrl.searchParams;
    const { page, limit, search } = parsePaginationParams(sp);
    const tenantIdParam = sp.get("tenantId") ?? "all";
    const actionParam = sp.get("action") ?? "all";
    const dateFrom = sp.get("dateFrom") ?? "";
    const dateTo = sp.get("dateTo") ?? "";

    const where: Prisma.ActivityLogWhereInput = {};

    if (tenantIdParam === "platform") {
      where.tenantId = null;
    } else if (tenantIdParam && tenantIdParam !== "all") {
      where.tenantId = tenantIdParam;
    }

    if (actionParam && actionParam !== "all") {
      where.action = actionParam;
    }

    if (search) {
      where.OR = [
        { actorName: { contains: search, mode: "insensitive" } },
        { targetLabel: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { action: { contains: search, mode: "insensitive" } },
      ];
    }

    if (dateFrom || dateTo) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
        createdAt.gte = new Date(`${dateFrom}T00:00:00.000Z`);
      }
      if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
        createdAt.lte = new Date(`${dateTo}T23:59:59.999Z`);
      }
      where.createdAt = createdAt;
    }

    const total = await db.activityLog.count({ where });
    const pagination = buildPaginationMeta(page, limit, total);
    const skip = (pagination.page - 1) * pagination.limit;

    const logs = await db.activityLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: pagination.limit,
      include: {
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
      },
    });

    const items = logs.map((log) => ({
      id: log.id,
      tenantId: log.tenantId,
      tenantName: log.tenant?.name ?? null,
      actorId: log.actorId,
      actorName: log.actorName,
      actorRole: log.actorRole,
      action: log.action,
      targetType: log.targetType,
      targetId: log.targetId,
      targetLabel: log.targetLabel,
      description: log.description,
      metadata: log.metadata,
      createdAt: log.createdAt.toISOString(),
    }));

    return NextResponse.json({ ok: true, items, pagination });
  } catch (err) {
    console.error("[api/admin/logs]", err);
    return NextResponse.json(
      { ok: false, error: "Platform logları yüklenemedi." },
      { status: 500 }
    );
  }
}
