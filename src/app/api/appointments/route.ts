import { NextResponse } from "next/server";
import type { AppointmentSource, AppointmentStatus, Prisma } from "@prisma/client";
import { getSessionUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination";
import { hasPermission } from "@/lib/permissions";
import { normalizePhone } from "@/lib/phone";
import { isValidDateKey } from "@/lib/scheduling/working-hours";
import { getLatestCallJobsForGroups } from "@/lib/santral/appointment-calls";
import { mapAppointmentGroup } from "@/features/appointments/lib/queries";

const ALLOWED_STATUSES: AppointmentStatus[] = [
  "PENDING",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
  "RESCHEDULED",
];

const ALLOWED_SOURCES: AppointmentSource[] = ["CRM", "WEBSITE"];

const HISTORY_STATUSES: AppointmentStatus[] = [
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
  "RESCHEDULED",
];

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user || user.isSuperAdmin || !user.tenantId) {
    return NextResponse.json(
      { ok: false, error: "Oturum açmanız gerekiyor." },
      { status: 401 }
    );
  }

  const canViewAll = hasPermission(user, "appointments_view_all");
  const canViewOwn = hasPermission(user, "appointments_view_own");
  if (!canViewAll && !canViewOwn) {
    return NextResponse.json(
      { ok: false, error: "Randevuları görüntüleme yetkiniz yok." },
      { status: 403 }
    );
  }

  const canViewPhone = hasPermission(user, "customers_view_phone");
  const { searchParams } = new URL(request.url);
  const pagination = parsePaginationParams(searchParams);

  const tab = (searchParams.get("tab") ?? "all").trim();
  const dateParam = (searchParams.get("date") ?? "").trim();
  const dateFrom = (searchParams.get("dateFrom") ?? "").trim();
  const dateTo = (searchParams.get("dateTo") ?? "").trim();
  const statusParam = (searchParams.get("status") ?? "").trim().toUpperCase();
  const sourceParam = (searchParams.get("source") ?? "").trim().toUpperCase();
  const staffIdParam = (searchParams.get("staffId") ?? "").trim();
  const whatsappSentParam = (searchParams.get("whatsappSent") ?? "").trim();
  const search = pagination.search;

  const legWhere: Prisma.AppointmentWhereInput = {
    tenantId: user.tenantId,
  };

  if (!canViewAll) {
    legWhere.staffId = user.id;
  } else if (staffIdParam && staffIdParam !== "all") {
    legWhere.staffId = staffIdParam;
  }

  if (dateParam && isValidDateKey(dateParam)) {
    legWhere.date = dateParam;
  } else if (dateFrom || dateTo) {
    const dateFilter: Prisma.StringFilter = {};
    if (dateFrom && isValidDateKey(dateFrom)) dateFilter.gte = dateFrom;
    if (dateTo && isValidDateKey(dateTo)) dateFilter.lte = dateTo;
    if (Object.keys(dateFilter).length > 0) legWhere.date = dateFilter;
  }

  if (statusParam && statusParam !== "ALL" && ALLOWED_STATUSES.includes(statusParam as AppointmentStatus)) {
    legWhere.status = statusParam as AppointmentStatus;
  } else if (tab === "pending") {
    legWhere.status = "PENDING";
  } else if (tab === "history") {
    legWhere.status = { in: HISTORY_STATUSES };
  } else if (tab === "today") {
    legWhere.status = { not: "RESCHEDULED" };
  }

  if (whatsappSentParam === "sent") {
    legWhere.whatsappSentCount = { gt: 0 };
  } else if (whatsappSentParam === "unsent") {
    legWhere.whatsappSentCount = 0;
  }

  if (search) {
    const orFilters: Prisma.AppointmentWhereInput[] = [
      { customerName: { contains: search, mode: "insensitive" } },
      { staffName: { contains: search, mode: "insensitive" } },
    ];
    if (canViewPhone) {
      orFilters.push({ customerPhone: { contains: search, mode: "insensitive" } });
      const normalizedSearchPhone = normalizePhone(search);
      if (normalizedSearchPhone.length >= 4) {
        orFilters.push({ customer: { phoneNormalized: { contains: normalizedSearchPhone } } });
      }
    }
    legWhere.OR = orFilters;
  }

  const groupWhere: Prisma.AppointmentGroupWhereInput = {
    tenantId: user.tenantId,
    appointments: { some: legWhere },
  };

  if (sourceParam && sourceParam !== "ALL" && ALLOWED_SOURCES.includes(sourceParam as AppointmentSource)) {
    groupWhere.source = sourceParam as AppointmentSource;
  }

  const sortDir: Prisma.SortOrder = pagination.sortDir === "asc" ? "asc" : "desc";
  let orderBy: Prisma.AppointmentGroupOrderByWithRelationInput[];
  if (pagination.sortBy === "createdAt") {
    orderBy = [{ createdAt: sortDir }];
  } else if (pagination.sortBy === "date") {
    orderBy = [{ date: sortDir }, { createdAt: sortDir }];
  } else if (tab === "today" || tab === "pending") {
    orderBy = [{ date: "asc" }, { createdAt: "asc" }];
  } else {
    orderBy = [{ date: "desc" }, { createdAt: "desc" }];
  }

  try {
    const total = await db.appointmentGroup.count({ where: groupWhere });
    const meta = buildPaginationMeta(pagination.page, pagination.limit, total);
    const skip = (meta.page - 1) * meta.limit;

    const groups = await db.appointmentGroup.findMany({
      where: groupWhere,
      include: {
        appointments: { orderBy: { legIndex: "asc" } },
        transaction: { select: { paymentMethod: true } },
      },
      orderBy,
      skip,
      take: meta.limit,
    });

    const items = groups
      .map((g) => mapAppointmentGroup(g, canViewPhone))
      .filter((item): item is NonNullable<typeof item> => item !== null);

    if (user.tenant?.callModuleEnabled && items.length > 0) {
      const jobsMap = await getLatestCallJobsForGroups(
        user.tenantId,
        items.map((i) => i.groupId)
      ).catch(() => new Map());
      for (const item of items) {
        item.callJob = jobsMap.get(item.groupId) ?? null;
      }
    }

    // Secondary stable sort inside page when viewing today/pending by startTime
    if ((tab === "today" || tab === "pending") && !pagination.sortBy) {
      items.sort((a, b) =>
        a.date !== b.date
          ? a.date.localeCompare(b.date)
          : a.startTime.localeCompare(b.startTime)
      );
    }

    return NextResponse.json({
      ok: true,
      items,
      pagination: meta,
    });
  } catch (err) {
    console.error("[GET /api/appointments]", err);
    return NextResponse.json(
      { ok: false, error: "Randevular yüklenirken bir hata oluştu." },
      { status: 500 }
    );
  }
}
