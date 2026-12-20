import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth/session";
import { assertPermission } from "@/lib/auth/guards";
import { recomputeCustomerStats } from "@/lib/scheduling/customer-stats";

const resolveSchema = z.object({
  action: z.enum(["acknowledge", "no_show", "cancelled"]),
  reason: z.string().trim().max(300).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user || user.isSuperAdmin || !user.tenantId) {
    return NextResponse.json(
      { ok: false, error: "Oturum açmanız gerekiyor." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = resolveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Geçersiz bildirim işlemi." },
      { status: 400 }
    );
  }

  const { action, reason } = parsed.data;

  // Reverting an auto-completed appointment requires cancel or confirm permission
  if (action === "no_show" || action === "cancelled") {
    const permConfirm = assertPermission(user, "appointments_confirm");
    const permCancel = assertPermission(user, "appointments_cancel");
    if (!permConfirm.ok && !permCancel.ok) {
      return NextResponse.json(
        { ok: false, error: "Bu işlem için yetkiniz bulunmuyor." },
        { status: 403 }
      );
    }
  }

  try {
    const result = await db.$transaction(async (tx) => {
      const notification = await tx.notification.findFirst({
        where: { id, tenantId: user.tenantId! },
      });

      if (!notification) {
        return { ok: false as const, status: 404, error: "Bildirim bulunamadı." };
      }

      const now = new Date();

      if (action === "acknowledge") {
        const updated = await tx.notification.update({
          where: { id: notification.id },
          data: {
            status: "ACKNOWLEDGED",
            resolvedById: user.id,
            resolvedAt: now,
          },
        });
        await logActivity(
          {
            tenantId: user.tenantId,
            actorId: user.id,
            actorName: user.fullName,
            actorRole: user.role,
            action: "notification_acknowledged",
            targetType: "notification",
            targetId: notification.id,
            targetLabel: notification.title,
            description: "Otomatik tamamlama bildirimi onaylandı.",
          },
          tx
        );
        return { ok: true as const, notification: updated };
      }

      // action === "no_show" | "cancelled"
      const newApptStatus = action === "no_show" ? "NO_SHOW" : "CANCELLED";
      const newNotifStatus =
        action === "no_show" ? "RESOLVED_NO_SHOW" : "RESOLVED_CANCELLED";

      if (notification.groupId) {
        const group = await tx.appointmentGroup.findFirst({
          where: { id: notification.groupId, tenantId: user.tenantId! },
          include: { appointments: true },
        });

        if (group) {
          await tx.appointment.updateMany({
            where: {
              tenantId: user.tenantId!,
              groupId: group.id,
              status: { in: ["PENDING", "CONFIRMED", "COMPLETED"] },
            },
            data: {
              status: newApptStatus,
              autoCompletedAt: null,
              cancelledReason:
                reason ||
                (action === "no_show"
                  ? "Bildirim merkezinden 'Gelmedi' olarak düzeltildi"
                  : "Bildirim merkezinden 'İptal' olarak düzeltildi"),
            },
          });

          // Remove generated transaction and its cascaded staff shares
          const existingTx = await tx.transaction.findUnique({
            where: { groupId: group.id },
          });
          if (existingTx) {
            await tx.transaction.delete({ where: { id: existingTx.id } });
          }

          await recomputeCustomerStats(tx, user.tenantId!, group.customerId);
        }
      }

      const updated = await tx.notification.update({
        where: { id: notification.id },
        data: {
          status: newNotifStatus,
          resolvedById: user.id,
          resolvedAt: now,
        },
      });

      await logActivity(
        {
          tenantId: user.tenantId,
          actorId: user.id,
          actorName: user.fullName,
          actorRole: user.role,
          action: "notification_reverted",
          targetType: "appointment_group",
          targetId: notification.groupId ?? notification.id,
          targetLabel: notification.title,
          description:
            action === "no_show"
              ? "Otomatik tamamlanan randevu 'Gelmedi' olarak düzeltildi ve ciro geri alındı."
              : "Otomatik tamamlanan randevu 'İptal' olarak düzeltildi ve ciro geri alındı.",
        },
        tx
      );

      return { ok: true as const, notification: updated };
    });

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json({
      ok: true,
      notification: {
        id: result.notification.id,
        status: result.notification.status,
        resolvedAt: result.notification.resolvedAt?.toISOString() ?? null,
      },
    });
  } catch (err) {
    console.error("[api/notifications/resolve]", err);
    return NextResponse.json(
      { ok: false, error: "Bildirim güncellenemedi." },
      { status: 500 }
    );
  }
}
