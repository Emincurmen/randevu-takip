import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission, requireTenantUser } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/permissions";
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination";
import { computeChurnRisk, type ChurnRisk } from "@/lib/analytics/churn";
import { formatDisplayPhone, maskPhone, normalizePhone } from "@/lib/phone";
import { computeAiProfileScore } from "@/lib/schemas/customer";
import { pluralizeTr } from "@/lib/terminology";
import { CustomersListClient } from "@/features/customers/customers-list-client";
import type { CustomerListItem } from "@/features/customers/types";

const CHURN_FILTERS = new Set(["all", "loyal", "normal", "at_risk", "lost"]);
const ARCHIVED_FILTERS = new Set(["false", "true", "all"]);
const SORT_FIELDS = new Set([
  "fullName",
  "totalSpent",
  "visitCount",
  "lastVisitAt",
  "createdAt",
]);

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireTenantUser();
  requirePermission(user, "customers_view");

  const resolvedParams = await searchParams;
  const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

  const { page, limit, search, sortBy, sortDir } = parsePaginationParams(resolvedParams);
  const churnParam = CHURN_FILTERS.has(pick(resolvedParams.churn))
    ? pick(resolvedParams.churn)
    : "all";
  const archivedParam = ARCHIVED_FILTERS.has(pick(resolvedParams.archived))
    ? pick(resolvedParams.archived)
    : "false";
  const tagParam = pick(resolvedParams.tag).trim();
  const safeSortBy = SORT_FIELDS.has(sortBy) ? sortBy : "createdAt";
  const safeSortDir: "asc" | "desc" = sortDir === "asc" ? "asc" : "desc";

  const canViewPhone = hasPermission(user, "customers_view_phone");
  const canManage = hasPermission(user, "customers_manage");
  const canDelete = canManage && user.role === "ADMIN";
  const canEditAiProfile = hasPermission(user, "customers_notes_traits");
  const canCreateAppointment = hasPermission(user, "appointments_create");
  const timezone = user.tenant.timezone;

  const where: Prisma.CustomerWhereInput = {
    tenantId: user.tenantId,
    ...(archivedParam === "false"
      ? { isArchived: false }
      : archivedParam === "true"
      ? { isArchived: true }
      : {}),
    ...(tagParam && tagParam !== "all" ? { tags: { has: tagParam } } : {}),
  };

  if (search) {
    const normalizedQuery = normalizePhone(search);
    const orClauses: Prisma.CustomerWhereInput[] = [
      { fullName: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { tags: { has: search } },
    ];
    if (canViewPhone && normalizedQuery.length >= 3) {
      orClauses.push({ phoneNormalized: { contains: normalizedQuery } });
    }
    where.OR = orClauses;
  }

  const orderBy: Prisma.CustomerOrderByWithRelationInput =
    safeSortBy === "fullName"
      ? { fullName: safeSortDir }
      : safeSortBy === "totalSpent"
      ? { totalSpent: safeSortDir }
      : safeSortBy === "visitCount"
      ? { visitCount: safeSortDir }
      : safeSortBy === "lastVisitAt"
      ? { lastVisitAt: { sort: safeSortDir, nulls: "last" } }
      : { createdAt: safeSortDir };

  const selectShape = {
    id: true,
    fullName: true,
    phoneNormalized: true,
    email: true,
    birthDate: true,
    gender: true,
    isArchived: true,
    tags: true,
    positiveTraits: true,
    negativeTraits: true,
    communicationPreference: true,
    preferredTimeOfDay: true,
    priceSensitivity: true,
    allergiesOrSensitivities: true,
    goodTraitsNote: true,
    badTraitsNote: true,
    totalSpent: true,
    visitCount: true,
    noShowCount: true,
    cancelCount: true,
    lastVisitAt: true,
    avgDaysBetweenVisits: true,
    createdAt: true,
    _count: { select: { notes: true } },
    notes: {
      where: { type: "WARNING" as const, isPinned: true },
      select: { id: true },
      take: 1,
    },
  };

  const toItem = (c: {
    id: string;
    fullName: string;
    phoneNormalized: string;
    email: string;
    birthDate: Date | null;
    gender: CustomerListItem["gender"];
    isArchived: boolean;
    tags: string[];
    positiveTraits: string[];
    negativeTraits: string[];
    communicationPreference: string;
    preferredTimeOfDay: string;
    priceSensitivity: string;
    allergiesOrSensitivities: string;
    goodTraitsNote: string;
    badTraitsNote: string;
    totalSpent: Prisma.Decimal;
    visitCount: number;
    noShowCount: number;
    cancelCount: number;
    lastVisitAt: Date | null;
    avgDaysBetweenVisits: number | null;
    createdAt: Date;
    _count: { notes: number };
    notes: { id: string }[];
  }): CustomerListItem => {
    const { risk, daysSinceLastVisit } = computeChurnRisk(c, timezone);
    const ai = computeAiProfileScore({
      email: c.email,
      birthDate: c.birthDate,
      gender: c.gender,
      tags: c.tags,
      positiveTraits: c.positiveTraits,
      negativeTraits: c.negativeTraits,
      communicationPreference: c.communicationPreference,
      preferredTimeOfDay: c.preferredTimeOfDay,
      priceSensitivity: c.priceSensitivity,
      allergiesOrSensitivities: c.allergiesOrSensitivities,
      goodTraitsNote: c.goodTraitsNote,
      badTraitsNote: c.badTraitsNote,
      visitCount: c.visitCount,
      notesCount: c._count.notes,
    });
    return {
      id: c.id,
      fullName: c.fullName,
      phoneDisplay: canViewPhone
        ? formatDisplayPhone(c.phoneNormalized)
        : maskPhone(c.phoneNormalized),
      phoneWhatsapp: canViewPhone ? c.phoneNormalized : null,
      phoneEditable: canViewPhone ? formatDisplayPhone(c.phoneNormalized) : null,
      email: c.email,
      birthDate: c.birthDate ? c.birthDate.toISOString().slice(0, 10) : null,
      gender: c.gender,
      isArchived: c.isArchived,
      tags: c.tags,
      totalSpent: Number(c.totalSpent),
      visitCount: c.visitCount,
      noShowCount: c.noShowCount,
      cancelCount: c.cancelCount,
      lastVisitAt: c.lastVisitAt ? c.lastVisitAt.toISOString() : null,
      avgDaysBetweenVisits: c.avgDaysBetweenVisits,
      churnRisk: risk,
      daysSinceLastVisit,
      aiScore: ai.score,
      aiMissingChecks: ai.missingChecks,
      hasAllergy: Boolean(c.allergiesOrSensitivities.trim()),
      hasWarningNote: c.notes.length > 0,
      createdAt: c.createdAt.toISOString(),
    };
  };

  const tagRowsPromise = db.customer.findMany({
    where: { tenantId: user.tenantId },
    select: { tags: true },
  });

  let items: CustomerListItem[];
  let pagination;
  let tagRows;

  if (churnParam === "all") {
    const [total, rows, fetchedTags] = await Promise.all([
      db.customer.count({ where }),
      db.customer.findMany({
        where,
        select: selectShape,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      tagRowsPromise,
    ]);
    tagRows = fetchedTags;
    pagination = buildPaginationMeta(page, limit, total);
    items = rows.map(toItem);
  } else {
    const [candidates, fetchedTags] = await Promise.all([
      db.customer.findMany({
        where,
        select: selectShape,
        orderBy,
      }),
      tagRowsPromise,
    ]);
    tagRows = fetchedTags;
    const filtered = candidates
      .map(toItem)
      .filter((i) => i.churnRisk === (churnParam as ChurnRisk));
    pagination = buildPaginationMeta(page, limit, filtered.length);
    const start = (pagination.page - 1) * pagination.limit;
    items = filtered.slice(start, start + pagination.limit);
  }

  const availableTags = Array.from(
    new Set(tagRows.flatMap((t) => t.tags).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "tr"));

  const customerLabel = user.tenant.terminology.customerLabel;

  return (
    <CustomersListClient
      initialItems={items}
      initialPagination={pagination}
      initialTags={availableTags}
      initialFilters={{
        search,
        churn: churnParam,
        archived: archivedParam,
        tag: tagParam || "all",
        sortBy: safeSortBy,
        sortDir: safeSortDir,
      }}
      currency={user.tenant.currency}
      customerLabel={customerLabel}
      customerPluralLabel={pluralizeTr(customerLabel)}
      permissions={{
        canViewPhone,
        canManage,
        canDelete,
        canEditAiProfile,
        canCreateAppointment,
      }}
    />
  );
}
