import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { logActivity } from "@/lib/audit";
import { db } from "@/lib/db";
import { pbxWebhookSchema } from "@/lib/schemas/appointment";
import { recomputeCustomerStats } from "@/lib/scheduling/customer-stats";

type RouteContext = { params: Promise<{ tenantSlug: string }> };

function constantTimeSecretEqual(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function extractWebhookSecret(request: Request): string {
  const headerSecret = request.headers.get("x-pbx-secret")?.trim();
  if (headerSecret) return headerSecret;
  const auth = request.headers.get("authorization")?.trim() ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return "";
}

export async function POST(request: Request, context: RouteContext) {
  const { tenantSlug } = await context.params;
  if (!tenantSlug) {
    return NextResponse.json({ ok: false, error: "Geçersiz tenant." }, { status: 400 });
  }

  const tenant = await db.tenant.findUnique({
    where: { slug: tenantSlug.toLowerCase() },
    include: {
      callIntegration: true,
    },
  });

  if (!tenant || !tenant.callIntegration || !tenant.callIntegration.pbxWebhookSecret) {
    return NextResponse.json(
      { ok: false, error: "Santral entegrasyonu bulunamadı." },
      { status: 404 }
    );
  }

  const providedSecret = extractWebhookSecret(request);
  const expectedSecret = tenant.callIntegration.pbxWebhookSecret;
  if (!constantTimeSecretEqual(providedSecret, expectedSecret)) {
    return NextResponse.json(
      { ok: false, error: "Geçersiz webhook anahtarı." },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }

  const parsed = pbxWebhookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Geçersiz webhook verisi." },
      { status: 400 }
    );
  }

  const payload = parsed.data;
  const integration = tenant.callIntegration;

  try {
    const result = await db.$transaction(async (tx) => {
      // Find queue item if provided or matching externalCallId
      const queueItem = payload.queueId
        ? await tx.appointmentCallQueue.findFirst({
            where: { id: payload.queueId, tenantId: tenant.id },
          })
        : await tx.appointmentCallQueue.findFirst({
            where: {
              tenantId: tenant.id,
              OR: [
                { externalCallId: payload.externalCallId },
                ...(payload.groupId ? [{ groupId: payload.groupId }] : []),
              ],
            },
            orderBy: { createdAt: "desc" },
          });

      const targetGroupId = payload.groupId ?? queueItem?.groupId ?? null;
      if (!targetGroupId) {
        return { ok: false as const, status: 404, error: "İlişkili randevu grubu bulunamadı." };
      }

      const group = await tx.appointmentGroup.findFirst({
        where: { id: targetGroupId, tenantId: tenant.id },
        include: {
          appointments: { orderBy: { legIndex: "asc" } },
        },
      });
      if (!group || group.appointments.length === 0) {
        return { ok: false as const, status: 404, error: "Randevu grubu bulunamadı." };
      }

      let newAppointmentStatus: "CONFIRMED" | "CANCELLED" | null = null;
      if (
        payload.dtmfDigit === integration.dtmfConfirmKey ||
        payload.status === "CONFIRMED_DTMF"
      ) {
        newAppointmentStatus = "CONFIRMED";
      } else if (
        payload.dtmfDigit === integration.dtmfCancelKey ||
        payload.status === "DECLINED_DTMF"
      ) {
        newAppointmentStatus = "CANCELLED";
      }

      const now = new Date();
      const firstLeg = group.appointments[0];

      if (queueItem) {
        await tx.appointmentCallQueue.update({
          where: { id: queueItem.id },
          data: {
            status:
              newAppointmentStatus === "CONFIRMED"
                ? "CONFIRMED_DTMF"
                : newAppointmentStatus === "CANCELLED"
                  ? "DECLINED_DTMF"
                  : payload.status,
            externalCallId: payload.externalCallId,
            lastDtmfDigit: payload.dtmfDigit ?? queueItem.lastDtmfDigit,
            lastError: payload.errorMessage ?? null,
          },
        });
      }

      if (newAppointmentStatus === "CONFIRMED" && firstLeg.status === "PENDING") {
        await tx.appointment.updateMany({
          where: { groupId: group.id, tenantId: tenant.id },
          data: {
            status: "CONFIRMED",
            confirmedAt: now,
            confirmedById: "pbx-webhook",
            confirmationMethod: "PBX_DTMF",
          },
        });

        await logActivity(
          {
            tenantId: tenant.id,
            actorId: "pbx-webhook",
            actorName: "Otomatik Santral",
            actorRole: "system",
            action: "appointment_confirmed",
            targetType: "appointment_group",
            targetId: group.id,
            targetLabel: firstLeg.customerName,
            description: `${firstLeg.customerName} (${group.date} ${firstLeg.startTime}) randevusu santral DTMF tuşlaması (${payload.dtmfDigit ?? integration.dtmfConfirmKey}) ile onaylandı.`,
            metadata: {
              externalCallId: payload.externalCallId,
              dtmfDigit: payload.dtmfDigit ?? null,
              confirmationMethod: "PBX_DTMF",
            },
          },
          tx
        );
      } else if (
        newAppointmentStatus === "CANCELLED" &&
        (firstLeg.status === "PENDING" || firstLeg.status === "CONFIRMED")
      ) {
        await tx.appointment.updateMany({
          where: { groupId: group.id, tenantId: tenant.id },
          data: {
            status: "CANCELLED",
            cancelledReason: `Otomatik santral tuşlaması ile iptal (DTMF: ${payload.dtmfDigit ?? integration.dtmfCancelKey})`,
          },
        });

        await recomputeCustomerStats(tx, tenant.id, group.customerId);
        await logActivity(
          {
            tenantId: tenant.id,
            actorId: "pbx-webhook",
            actorName: "Otomatik Santral",
            actorRole: "system",
            action: "appointment_cancelled",
            targetType: "appointment_group",
            targetId: group.id,
            targetLabel: firstLeg.customerName,
            description: `${firstLeg.customerName} (${group.date} ${firstLeg.startTime}) randevusu santral DTMF tuşlaması (${payload.dtmfDigit ?? integration.dtmfCancelKey}) ile iptal edildi.`,
            metadata: {
              externalCallId: payload.externalCallId,
              dtmfDigit: payload.dtmfDigit ?? null,
            },
          },
          tx
        );
      } else {
        await logActivity(
          {
            tenantId: tenant.id,
            actorId: "pbx-webhook",
            actorName: "Otomatik Santral",
            actorRole: "system",
            action: "appointment_updated",
            targetType: "appointment_group",
            targetId: group.id,
            targetLabel: firstLeg.customerName,
            description: `Santral arama durumu güncellendi: ${payload.status} (${payload.externalCallId}).`,
            metadata: {
              externalCallId: payload.externalCallId,
              status: payload.status,
              dtmfDigit: payload.dtmfDigit ?? null,
            },
          },
          tx
        );
      }

      return {
        ok: true as const,
        groupId: group.id,
        newStatus: newAppointmentStatus ?? firstLeg.status,
      };
    });

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: result.status }
      );
    }

    revalidatePath("/appointments");
    revalidatePath("/");

    return NextResponse.json({
      ok: true,
      groupId: result.groupId,
      newStatus: result.newStatus,
    });
  } catch (err) {
    console.error("[POST /api/webhooks/pbx/[tenantSlug]]", err);
    return NextResponse.json(
      { ok: false, error: "Webhook işlenirken bir hata oluştu." },
      { status: 500 }
    );
  }
}
