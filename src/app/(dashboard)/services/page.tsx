import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission, requireTenantUser } from "@/lib/auth/guards";
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination";
import { pluralizeTr } from "@/lib/terminology";
import { ServicesListClient } from "@/features/services/services-list-client";
import type { ServiceListItem } from "@/features/services/types";

const SORT_FIELDS = new Set([
  "name",
  "category",
  "durationMinutes",
  "price",
  "sortOrder",
  "createdAt",
]);

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireTenantUser();
  requirePermission(user, "services_manage");

  const resolvedParams = await searchParams;
  const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

  const { page, limit, search, sortBy, sortDir } = parsePaginationParams(resolvedParams);
  const category = pick(resolvedParams.category).trim() || "all";
  const isActiveParam = pick(resolvedParams.isActive) || "all";
  const safeSortBy = SORT_FIELDS.has(sortBy) ? sortBy : "sortOrder";
  const safeSortDir: "asc" | "desc" = sortDir === "desc" ? "desc" : "asc";

  const where: Prisma.ServiceWhereInput = {
    tenantId: user.tenantId,
    ...(category !== "all" ? { category } : {}),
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
          where: { user: { isActive: true, isBookable: true } },
          include: { user: { select: { id: true, fullName: true } } },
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
    specialists: s.specialists.map((sp) => ({
      id: sp.user.id,
      fullName: sp.user.fullName,
    })),
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  }));

  const serviceLabel = user.tenant.terminology.serviceLabel;

  return (
    <ServicesListClient
      initialItems={items}
      initialPagination={buildPaginationMeta(page, limit, total)}
      initialCategories={categoryRows.map((c) => c.category).filter(Boolean)}
      specialists={specialists}
      initialFilters={{
        search,
        category,
        isActive: isActiveParam,
        sortBy: safeSortBy,
        sortDir: safeSortDir,
      }}
      currency={user.tenant.currency}
      serviceLabel={serviceLabel}
      servicePluralLabel={pluralizeTr(serviceLabel)}
      specialistLabel={user.tenant.terminology.specialistLabel}
    />
  );
}
