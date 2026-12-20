import { NextResponse, type NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { assertPermission } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/permissions";
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination";
import { formatDisplayPhone, maskPhone } from "@/lib/phone";
import { getTodayDateKey } from "@/lib/scheduling/working-hours";
import { summarizeServiceNames } from "@/lib/utils";
import type { CustomerAppointmentItem } from "@/features/customers/types";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ customerId: string }> }
) {
  const user = await getSessionUser();
  const guard = assertPermission(user, "customers_view");
  if (!guard.ok) {
    return NextResponse.json({ ok: false, error: guard.error }, { status: user ? 403 : 401 });
  }
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return NextResponse.json({ ok: false, error: "İşletme oturumu bulunamadı." }, { status: 401 });
  }

  const { customerId } = await context.params;
  const sp = request.nextUrl.searchParams;
  const { page, limit } = parsePaginationParams(sp);
  const scope = sp.get("scope") ?? "all";
  const todayKey = getTodayDateKey(user.tenant.timezone);
  const canViewPhone = hasPermission(user, "customers_view_phone");
  const canViewAllAppointments = hasPermission(user, "appointments_view_all");

  try {
    const customer = await db.customer.findFirst({
      where: { id: customerId, tenantId: user.tenantId },
      select: { id: true },
    });
    if (!customer) {
      return NextResponse.json({ ok: false, error: "Müşteri bulunamadı." }, { status: 404 });
    }

    const where: Prisma.AppointmentWhereInput = {
      tenantId: user.tenantId,
      customerId: customer.id,
      ...(!canViewAllAppointments ? { staffId: user.id } : {}),
      ...(scope === "upcoming"
        ? { date: { gte: todayKey }, status: { in: ["PENDING", "CONFIRMED"] } }
        : scope === "past"
        ? { OR: [{ date: { lt: todayKey } }, { status: { in: ["COMPLETED", "CANCELLED", "NO_SHOW", "RESCHEDULED"] } }] }
        : {}),
    };

    const [total, rows] = await Promise.all([
      db.appointment.count({ where }),
      db.appointment.findMany({
        where,
        include: { group: { select: { source: true } } },
        orderBy: [{ date: "desc" }, { startTime: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const pagination = buildPaginationMeta(page, limit, total);
    const items: CustomerAppointmentItem[] = rows.map((a) => ({
      id: a.id,
      groupId: a.groupId,
      date: a.date,
      startTime: a.startTime,
      endTime: a.endTime,
      durationMinutes: a.durationMinutes,
      staffId: a.staffId,
      staffName: a.staffName,
      servicesLabel: summarizeServiceNames(a.servicesSnapshot),
      status: a.status,
      price: Number(a.price),
      customerPhoneDisplay: canViewPhone
        ? formatDisplayPhone(a.customerPhone)
        : maskPhone(a.customerPhone),
      source: a.group.source,
      confirmationMethod: a.confirmationMethod,
      whatsappSentCount: a.whatsappSentCount,
    }));

    return NextResponse.json({ ok: true, items, pagination });
  } catch (err) {
    console.error("[api/customers/[id]/appointments GET]", err);
    return NextResponse.json(
      { ok: false, error: "Randevu geçmişi yüklenemedi." },
      { status: 500 }
    );
  }
}
