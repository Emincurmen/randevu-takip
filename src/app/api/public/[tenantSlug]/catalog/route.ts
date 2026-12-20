import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  DEFAULT_SCHEDULING_SETTINGS,
  DEFAULT_WORKING_HOURS,
  normalizeWorkingHours,
} from "@/lib/scheduling/working-hours";
import { getTerminology } from "@/lib/terminology";
import {
  buildPublicCorsHeaders,
  isPublicBookingAllowed,
  publicRateLimit,
  resolvePublicTenant,
  tooManyRequestsResponse,
} from "../_shared";

type RouteContext = { params: Promise<{ tenantSlug: string }> };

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

  const limit = await publicRateLimit(request, `catalog:${tenant.slug}`, 60, 60);
  if (!limit.allowed) return tooManyRequestsResponse(headers);

  const [settingsRecord, serviceRows, staffRows] = await Promise.all([
    db.tenantSettings.findUnique({ where: { tenantId: tenant.id } }),
    db.service.findMany({
      where: { tenantId: tenant.id, isActive: true },
      include: { specialists: { select: { userId: true } } },
      orderBy: [{ sortOrder: "asc" }, { category: "asc" }, { name: "asc" }],
    }),
    db.user.findMany({
      where: { tenantId: tenant.id, isActive: true, isBookable: true },
      select: { id: true, fullName: true, avatarUrl: true },
      orderBy: { fullName: "asc" },
    }),
  ]);

  const activeStaffIds = new Set(staffRows.map((s) => s.id));
  const workingHours = settingsRecord
    ? normalizeWorkingHours(settingsRecord.workingHours)
    : DEFAULT_WORKING_HOURS;

  const services = serviceRows.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    category: s.category,
    durationMinutes: s.durationMinutes,
    price: Number(s.price),
    colorTag: s.colorTag,
    specialistIds: s.specialists
      .map((sp) => sp.userId)
      .filter((id) => activeStaffIds.has(id)),
  }));

  const staff = staffRows.map((u) => ({
    id: u.id,
    name: u.fullName,
    avatarUrl: u.avatarUrl,
  }));

  const terminology = getTerminology(tenant.businessType, tenant.terminology);

  return NextResponse.json(
    {
      ok: true,
      tenant: {
        name: tenant.name,
        slug: tenant.slug,
        phone: tenant.phone,
        address: tenant.address,
        timezone: tenant.timezone,
        currency: tenant.currency,
        terminology,
      },
      workingHours,
      scheduling: {
        serviceRecoveryMinutes:
          settingsRecord?.serviceRecoveryMinutes ??
          DEFAULT_SCHEDULING_SETTINGS.serviceRecoveryMinutes,
        schedulingSlotMinutes:
          settingsRecord?.schedulingSlotMinutes ??
          DEFAULT_SCHEDULING_SETTINGS.schedulingSlotMinutes,
        crossStaffTransitionMinutes:
          settingsRecord?.crossStaffTransitionMinutes ??
          DEFAULT_SCHEDULING_SETTINGS.crossStaffTransitionMinutes,
      },
      services,
      staff,
    },
    { headers }
  );
}
