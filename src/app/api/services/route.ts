import { NextResponse, type NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination";
import type { ServiceListItem } from "@/features/services/types";

const SORT_FIELDS = new Set([
  "name",
  "category",
  "durationMinutes",
  "price",
  "sortOrder",
  "createdAt",
]);

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return NextResponse.json(
      { ok: false, error: "Oturum açmanız gerekiyor." },
      { status: 401 }
    );
  }

  try {
    const sp = request.nextUrl.searchParams;
    const { page, limit, search, sortBy, sortDir } = parsePaginationParams(sp);
    const category = (sp.get("category") ?? "").trim();
    const isActiveParam = sp.get("isActive") ?? "all";
    const safeSortBy = SORT_FIELDS.has(sortBy) ? sortBy : "sortOrder";
    const safeSortDir: "asc" | "desc" = sortDir === "desc" ? "desc" : "asc";

    const where: Prisma.ServiceWhereInput = {
      tenantId: user.tenantId,
      ...(category && category !== "all" ? { category } : {}),
      ...(isActiveParam === "true"
        ? { isActive: true }
        : isActiveParam === "false"
        ? { isActive: false }
        : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { category: { contains: search, mode: "insensitive" } },
              { description: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const orderBy: Prisma.ServiceOrderByWithRelationInput[] =
      safeSortBy === "name"
        ? [{ name: safeSortDir }]
        : safeSortBy === "category"
        ? [{ category: safeSortDir }, { name: "asc" }]
        : safeSortBy === "durationMinutes"
        ? [{ durationMinutes: safeSortDir }]
        : safeSortBy === "price"
        ? [{ price: safeSortDir }]
        : safeSortBy === "createdAt"
        ? [{ createdAt: safeSortDir }]
        : [{ sortOrder: safeSortDir }, { category: "asc" }, { name: "asc" }];

    const [total, rows, categoryRows, specialists] = await Promise.all([
      db.service.count({ where }),
      db.service.findMany({
        where,
        include: {
          specialists: {
            where: {
              user: { isActive: true, isBookable: true },
            },
            include: {
              user: { select: { id: true, fullName: true } },
            },
          },
        },
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      db.service.findMany({
        where: { tenantId: user.tenantId },
        select: { category: true },
        distinct: ["category"],
        orderBy: { category: "asc" },
      }),
      db.user.findMany({
        where: { tenantId: user.tenantId, isActive: true, isBookable: true },
        select: { id: true, fullName: true },
        orderBy: { fullName: "asc" },
      }),
    ]);

    const pagination = buildPaginationMeta(page, limit, total);
    const items: ServiceListItem[] = rows.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      category: s.category,
      durationMinutes: s.durationMinutes,
      price: Number(s.price),
      colorTag: s.colorTag || "#0284c7",
      isActive: s.isActive,
      sortOrder: s.sortOrder,
      specialists: s.specialists.map((spRow) => ({
        id: spRow.user.id,
        fullName: spRow.user.fullName,
      })),
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));

    const categories = categoryRows.map((c) => c.category).filter(Boolean);

    return NextResponse.json({
      ok: true,
      items,
      pagination,
      categories,
      specialists,
    });
  } catch (err) {
    console.error("[api/services GET]", err);
    return NextResponse.json(
      { ok: false, error: "Hizmet listesi yüklenemedi." },
      { status: 500 }
    );
  }
}
