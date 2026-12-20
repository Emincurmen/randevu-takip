import { NextResponse } from "next/server";
import type { AppointmentStatus } from "@prisma/client";
import { db } from "@/lib/db";
import {
  DEFAULT_WORKING_HOURS,
  getDayKeyFromDateKey,
  getNowTimeKey,
  getTodayDateKey,
  isValidDateKey,
  normalizeWorkingHours,
} from "@/lib/scheduling/working-hours";
import {
  buildPublicCorsHeaders,
  isPublicBookingAllowed,
  publicRateLimit,
  resolvePublicTenant,
  tooManyRequestsResponse,
} from "../_shared";

type RouteContext = { params: Promise<{ tenantSlug: string }> };

const BUSY_STATUSES: AppointmentStatus[] = [
  "PENDING",
  "CONFIRMED",
  "COMPLETED",
  "NO_SHOW",
];

export async function OPTIONS(request: Request, context: RouteContext) {
  const { tenantSlug } = await context.params;
  const tenant = await resolvePublicTenant(tenantSlug);
  const headers = buildPublicCorsHeaders(
    request.headers.get("origin"),
    tenant?.allowedOrigins ?? ""
  );
  return new NextResponse(null, { status: 204, headers });
}

export async function GET(request: Request, context: RouteContext) {
  const { tenantSlug } = await context.params;
  const tenant = await resolvePublicTenant(tenantSlug);
  const headers = buildPublicCorsHeaders(
    request.headers.get("origin"),
    tenant?.allowedOrigins ?? ""
  );

  if (!tenant || !isPublicBookingAllowed(tenant)) {
    return NextResponse.json(
      { ok: false, error: "İşletme bulunamadı veya online randevu kapalı." },
      { status: 404, headers }
    );
  }

  const limit = await publicRateLimit(request, `avail:${tenant.slug}`, 90, 60);
  if (!limit.allowed) return tooManyRequestsResponse(headers);

  const date = new URL(request.url).searchParams.get("date") ?? "";
  if (!isValidDateKey(date)) {
    return NextResponse.json(
      { ok: false, error: "date parametresi geçerli bir YYYY-MM-DD tarihi olmalıdır." },
      { status: 400, headers }
    );
  }

  const [settingsRecord, appointments] = await Promise.all([
    db.tenantSettings.findUnique({ where: { tenantId: tenant.id } }),
    db.appointment.findMany({
      where: {
        tenantId: tenant.id,
        date,
        status: { in: BUSY_STATUSES },
      },
      select: {
        staffId: true,
        startTime: true,
        endTime: true,
      },
      orderBy: { startTime: "asc" },
    }),
  ]);

  const workingHours = settingsRecord
    ? normalizeWorkingHours(settingsRecord.workingHours)
    : DEFAULT_WORKING_HOURS;
  const day = workingHours[getDayKeyFromDateKey(date)];

  const todayKey = getTodayDateKey(tenant.timezone);
  const nowTime = getNowTimeKey(tenant.timezone);

  return NextResponse.json(
    {
      ok: true,
      date,
      nowTime,
      isPast: date < todayKey,
      isToday: date === todayKey,
      isOpen: day.isOpen,
      open: day.open,
      close: day.close,
      busy: appointments.map((a) => ({
        staffId: a.staffId,
        startTime: a.startTime,
        endTime: a.endTime,
      })),
    },
    { headers }
  );
}
