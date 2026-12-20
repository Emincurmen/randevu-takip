import { NextResponse, type NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { assertPermission } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/permissions";
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination";
import { computeChurnRisk, type ChurnRisk } from "@/lib/analytics/churn";
import {
  formatDisplayPhone,
  maskPhone,
  normalizePhone,
} from "@/lib/phone";
import { computeAiProfileScore } from "@/lib/schemas/customer";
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

function mapCustomerRow(
  c: {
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
  },
  timezone: string,
  canViewPhone: boolean
): CustomerListItem {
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

  const displayPhone = canViewPhone
    ? formatDisplayPhone(c.phoneNormalized)
    : maskPhone(c.phoneNormalized);

  return {
    id: c.id,
    fullName: c.fullName,
    phoneDisplay: displayPhone,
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
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  const guard = assertPermission(user, "customers_view");
  if (!guard.ok) {
    return NextResponse.json({ ok: false, error: guard.error }, { status: user ? 403 : 401 });
  }
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return NextResponse.json({ ok: false, error: "İşletme oturumu bulunamadı." }, { status: 401 });
  }

  try {
    const sp = request.nextUrl.searchParams;
    const { page, limit, search, sortBy, sortDir } = parsePaginationParams(sp);
    const churnParam = CHURN_FILTERS.has(sp.get("churn") ?? "") ? (sp.get("churn") as string) : "all";
    const archivedParam = ARCHIVED_FILTERS.has(sp.get("archived") ?? "")
      ? (sp.get("archived") as string)
      : "false";
    const tagParam = (sp.get("tag") ?? "").trim();
    const safeSortBy = SORT_FIELDS.has(sortBy) ? sortBy : "createdAt";
    const safeSortDir: "asc" | "desc" = sortDir === "asc" ? "asc" : "desc";
    const canViewPhone = hasPermission(user, "customers_view_phone");
    const timezone = user.tenant.timezone;

    const where: Prisma.CustomerWhereInput = {
      tenantId: user.tenantId,
      ...(archivedParam === "false"
        ? { isArchived: false }
        : archivedParam === "true"
        ? { isArchived: true }
        : {}),
      ...(tagParam ? { tags: { has: tagParam } } : {}),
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

    const allTagsPromise = db.customer.findMany({
      where: { tenantId: user.tenantId },
      select: { tags: true },
    });

    if (churnParam === "all") {
      const [total, rows, tagRows] = await Promise.all([
        db.customer.count({ where }),
        db.customer.findMany({
          where,
          select: selectShape,
          orderBy,
          skip: (page - 1) * limit,
          take: limit,
        }),
        allTagsPromise,
      ]);

      const pagination = buildPaginationMeta(page, limit, total);
      const items = rows.map((row) => mapCustomerRow(row, timezone, canViewPhone));
      const availableTags = Array.from(
        new Set(tagRows.flatMap((t) => t.tags).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b, "tr"));

      return NextResponse.json({ ok: true, items, pagination, availableTags });
    }

    // Churn filter requires live read-time calculation across tenant rows matching DB filters.
    const [candidates, tagRows] = await Promise.all([
      db.customer.findMany({
        where,
        select: selectShape,
        orderBy,
      }),
      allTagsPromise,
    ]);

    const filtered = candidates
      .map((row) => mapCustomerRow(row, timezone, canViewPhone))
      .filter((item) => item.churnRisk === (churnParam as ChurnRisk));

    const pagination = buildPaginationMeta(page, limit, filtered.length);
    const start = (pagination.page - 1) * pagination.limit;
    const items = filtered.slice(start, start + pagination.limit);
    const availableTags = Array.from(
      new Set(tagRows.flatMap((t) => t.tags).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, "tr"));

    return NextResponse.json({ ok: true, items, pagination, availableTags });
  } catch (err) {
    console.error("[api/customers GET]", err);
    return NextResponse.json(
      { ok: false, error: "Müşteri listesi yüklenemedi." },
      { status: 500 }
    );
  }
}
