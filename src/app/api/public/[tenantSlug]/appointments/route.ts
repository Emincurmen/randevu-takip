import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { logActivity } from "@/lib/audit";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import { publicBookingSchema } from "@/lib/schemas/appointment";
import { reserveAppointmentGroup } from "@/lib/scheduling/booking-engine";
import { getTodayDateKey } from "@/lib/scheduling/working-hours";
import { summarizeServiceNames } from "@/lib/utils";
import { publishLive } from "@/lib/live";
import { scheduleAppointmentGroupById } from "@/lib/santral/appointment-calls";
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

export async function POST(request: Request, context: RouteContext) {
  const { tenantSlug } = await context.params;
  const tenant = await resolvePublicTenant(tenantSlug);
  const headers = buildPublicCorsHeaders(
    request.headers.get("origin"),
    tenant?.allowedOrigins ?? ""
  );

  if (!tenant || !isPublicBookingAllowed(tenant)) {
    return NextResponse.json(
      { ok: false, error: "İşletme bulunamadı veya online randevu şu an kapalı." },
      { status: 404, headers }
    );
  }

  const limit = await publicRateLimit(request, `book:${tenant.slug}`, 10, 600);
  if (!limit.allowed) return tooManyRequestsResponse(headers);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Geçersiz JSON gövdesi." },
      { status: 400, headers }
    );
  }

  const parsed = publicBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Geçersiz form verisi." },
      { status: 400, headers }
    );
  }

  const { customerFullName, customerPhone, customerEmail, date, startTime, steps, notes } =
    parsed.data;

  const todayKey = getTodayDateKey(tenant.timezone);
  if (date < todayKey) {
    return NextResponse.json(
      { ok: false, error: "Geçmiş bir tarihe randevu talebi oluşturulamaz." },
      { status: 400, headers }
    );
  }

  const phoneNormalized = normalizePhone(customerPhone);
  if (!phoneNormalized) {
    return NextResponse.json(
      { ok: false, error: "Geçerli bir telefon numarası giriniz." },
      { status: 400, headers }
    );
  }

  try {
    // Single atomic transaction: rejects duplicate same-day booking or slot conflict
    // WITHOUT creating an orphan customer row.
    const txResult = await db.$transaction(async (tx) => {
      let customer = await tx.customer.findUnique({
        where: {
          tenantId_phoneNormalized: {
            tenantId: tenant.id,
            phoneNormalized,
          },
        },
        select: { id: true, fullName: true, phoneRaw: true },
      });

      if (customer) {
        const duplicate = await tx.appointment.findFirst({
          where: {
            tenantId: tenant.id,
            customerId: customer.id,
            date,
            status: { in: ["PENDING", "CONFIRMED"] },
          },
          select: { id: true },
        });
        if (duplicate) {
          const msg = tenant.phone
            ? `Bu tarih için zaten aktif bir randevu talebiniz var. Değişiklik için lütfen ${tenant.phone} numarasını arayın.`
            : "Bu tarih için zaten aktif bir randevu talebiniz var. Değişiklik için lütfen işletmeyle iletişime geçin.";
          throw new Error(`__BOOKING_CONFLICT__:${msg}`);
        }
      } else {
        customer = await tx.customer.create({
          data: {
            tenantId: tenant.id,
            fullName: customerFullName.trim(),
            phoneRaw: customerPhone.trim(),
            phoneNormalized,
            email: customerEmail?.trim() ?? "",
            createdBy: "website",
          },
          select: { id: true, fullName: true, phoneRaw: true },
        });
      }

      const reserved = await reserveAppointmentGroup(tx, {
        tenantId: tenant.id,
        steps,
        date,
        startTime,
        customerId: customer.id,
        customerName: customer.fullName,
        customerPhone: customer.phoneRaw,
        notes,
        source: "WEBSITE",
        createdById: null,
      });

      if (!reserved.ok) {
        throw new Error(`__BOOKING_CONFLICT__:${reserved.error}`);
      }

      const allServices = reserved.legs.flatMap((l) => l.services);
      const serviceSummary = summarizeServiceNames(allServices);

      await tx.notification.create({
        data: {
          tenantId: tenant.id,
          type: "NEW_BOOKING",
          groupId: reserved.groupId,
          title: "Yeni Online Randevu Talebi",
          message: `${customer.fullName} — ${date} ${startTime} (${serviceSummary})`,
          metadata: {
            date,
            startTime,
            customerName: customer.fullName,
            legCount: reserved.legs.length,
            source: "WEBSITE",
          },
          status: "UNREAD",
        },
      });

      await logActivity(
        {
          tenantId: tenant.id,
          actorId: "website",
          actorName: "Online Randevu",
          actorRole: "system",
          action: "appointment_created",
          targetType: "appointment_group",
          targetId: reserved.groupId,
          targetLabel: customer.fullName,
          description: `Online randevu talebi oluşturuldu: ${customer.fullName}, ${date} ${startTime} (${serviceSummary}).`,
          metadata: { date, startTime, source: "WEBSITE", legCount: reserved.legs.length },
        },
        tx
      );

      return reserved;
    });

    revalidatePath("/appointments");
    revalidatePath("/");
    publishLive(tenant.id, "notifications", "appointments");

    if (tenant.subscription?.callModuleEnabled) {
      await scheduleAppointmentGroupById(tenant.id, txResult.groupId);
    }

    return NextResponse.json(
      {
        ok: true,
        groupId: txResult.groupId,
        legs: txResult.legs.map((l) => ({
          appointmentId: l.appointmentId,
          staffName: l.staffName,
          startTime: l.startTime,
          endTime: l.endTime,
        })),
        message: "Randevu talebiniz alındı. Onaylandığında size bilgi verilecektir.",
      },
      { status: 201, headers }
    );
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("__BOOKING_CONFLICT__:")) {
      return NextResponse.json(
        { ok: false, error: err.message.replace("__BOOKING_CONFLICT__:", "") },
        { status: 409, headers }
      );
    }
    console.error("[POST /api/public/[tenantSlug]/appointments]", err);
    return NextResponse.json(
      { ok: false, error: "Randevu talebi oluşturulurken bir hata oluştu." },
      { status: 500, headers }
    );
  }
}
