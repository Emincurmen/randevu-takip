import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { maskPhone } from "@/lib/phone";
import { requireSantralTenant } from "@/lib/santral/route-auth";
import { formatPhoneTR } from "@/lib/santral/scenario";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const auth = await requireSantralTenant([
    "appointments_view_all",
    "appointments_confirm",
    "customers_view",
    "settings_manage",
  ]);
  if (!auth.ok) return auth.response;

  const filter = req.nextUrl.searchParams.get("filter") === "handled" ? "handled" : "pending";
  const canViewPhone = hasPermission(auth.user, "customers_view_phone");

  const jobs = await db.callJob.findMany({
    where: {
      firmId: auth.firmId,
      result: { in: ["callback", "reschedule"] },
      handledAt: filter === "handled" ? { not: null } : null,
    },
    orderBy: [{ createdAt: "desc" }],
    take: 150,
  });

  const groupIds = jobs
    .filter((j) => j.refType === "randevu")
    .map((j) => j.refId);

  const groups = groupIds.length
    ? await db.appointmentGroup.findMany({
        where: { tenantId: auth.firmId, id: { in: groupIds } },
        include: {
          customer: { select: { id: true, fullName: true, phoneRaw: true, phoneNormalized: true } },
          appointments: { orderBy: { legIndex: "asc" }, take: 1 },
        },
      })
    : [];

  const groupMap = new Map(groups.map((g) => [g.id, g]));

  const items = jobs.map((job) => {
    const group = job.refType === "randevu" ? groupMap.get(job.refId) : undefined;
    const payload = (job.payload && typeof job.payload === "object" ? job.payload : {}) as {
      to?: string;
      contact?: { name?: string };
    };
    const rawPhone =
      group?.customer.phoneRaw ||
      group?.customer.phoneNormalized ||
      payload.to ||
      "";
    const leg = group?.appointments[0];

    return {
      id: job.id.toString(),
      refType: job.refType,
      refId: job.refId,
      callId: job.callId,
      customerId: group?.customer.id ?? null,
      customerName:
        group?.customer.fullName || payload.contact?.name || "Bilinmeyen kişi",
      phone: canViewPhone ? formatPhoneTR(rawPhone) : maskPhone(rawPhone),
      appointmentDate: leg?.date ?? group?.date ?? null,
      appointmentTime: leg?.startTime ?? null,
      appointmentStatus: leg?.status ?? null,
      result: job.result,
      resultText: job.resultText,
      outcome: job.outcome,
      pressedKey: job.pressedKey,
      handledAt: job.handledAt ? job.handledAt.toISOString() : null,
      createdAt: job.createdAt.toISOString(),
      callUpdatedAt: job.callUpdatedAt ? job.callUpdatedAt.toISOString() : null,
    };
  });

  const pendingCount = await db.callJob.count({
    where: {
      firmId: auth.firmId,
      result: { in: ["callback", "reschedule"] },
      handledAt: null,
    },
  });

  return NextResponse.json({ ok: true, items, pendingCount });
}
