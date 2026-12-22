"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/audit";
import { assertPermission } from "@/lib/auth/guards";
import { getSessionUser } from "@/lib/auth/session";
import { getTodayDateKey } from "@/lib/scheduling/working-hours";

export type DataWipeCategory =
  | "customers"
  | "active_appointments"
  | "past_appointments"
  | "transactions"
  | "notifications";

const wipeSchema = z.object({
  categories: z
    .array(
      z.enum([
        "customers",
        "active_appointments",
        "past_appointments",
        "transactions",
        "notifications",
      ])
    )
    .min(1, "En az bir veri kategorisi seçiniz."),
  confirmationText: z.string().trim().min(1, "Onay metnini giriniz."),
});

function isSilConfirmation(value: string): boolean {
  const trimmed = value.trim();
  const trLower = trimmed.toLocaleLowerCase("tr-TR");
  const asciiLower = trimmed.toLocaleLowerCase("en-US");
  return trLower === "sil" || asciiLower === "sil";
}

export async function wipeTenantDataAction(input: {
  categories: DataWipeCategory[];
  confirmationText: string;
}): Promise<
  | { ok: true; deletedCounts: Record<string, number> }
  | { ok: false; error: string }
> {
  const user = await getSessionUser();
  if (!user || user.isSuperAdmin || !user.tenantId || !user.tenant) {
    return { ok: false, error: "Oturum açmanız gerekiyor." };
  }
  const perm = assertPermission(user, "data_management");
  if (!perm.ok) {
    return { ok: false, error: perm.error };
  }

  const parsed = wipeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Geçersiz silme isteği.",
    };
  }

  if (!isSilConfirmation(parsed.data.confirmationText)) {
    return {
      ok: false,
      error: 'İşlemi onaylamak için kutucuğa tam olarak "sil" yazınız.',
    };
  }

  const tenantId = user.tenantId;
  const todayKey = getTodayDateKey(user.tenant.timezone);
  const selected = new Set<DataWipeCategory>(parsed.data.categories);
  const deletedCounts: Record<string, number> = {};

  try {
    await db.$transaction(async (tx) => {
      // Strictly NEVER touch ActivityLog, SubscriptionInvoice, or other tenants!
      if (selected.has("notifications")) {
        const res = await tx.notification.deleteMany({ where: { tenantId } });
        deletedCounts.notifications = res.count;
      }

      if (selected.has("transactions")) {
        await tx.transactionStaffShare.deleteMany({ where: { tenantId } });
        const res = await tx.transaction.deleteMany({ where: { tenantId } });
        deletedCounts.transactions = res.count;
        if (!selected.has("customers")) {
          await tx.customer.updateMany({
            where: { tenantId },
            data: { totalSpent: 0 },
          });
        }
      }

      if (selected.has("active_appointments")) {
        const res = await tx.appointment.deleteMany({
          where: {
            tenantId,
            date: { gte: todayKey },
            status: { in: ["PENDING", "CONFIRMED"] },
          },
        });
        deletedCounts.active_appointments = res.count;

        // Clean empty groups left behind
        await tx.appointmentGroup.deleteMany({
          where: {
            tenantId,
            appointments: { none: {} },
            ...(!selected.has("transactions")
              ? { transaction: { is: null } }
              : {}),
          },
        });
      }

      if (selected.has("past_appointments")) {
        const res = await tx.appointment.deleteMany({
          where: {
            tenantId,
            OR: [
              { date: { lt: todayKey } },
              { status: { in: ["COMPLETED", "CANCELLED", "NO_SHOW", "RESCHEDULED"] } },
            ],
          },
        });
        deletedCounts.past_appointments = res.count;

        await tx.appointmentGroup.deleteMany({
          where: {
            tenantId,
            appointments: { none: {} },
            ...(!selected.has("transactions")
              ? { transaction: { is: null } }
              : {}),
          },
        });
      }

      if (selected.has("customers")) {
        // Delete dependent customer records within this tenant only
        await tx.transactionStaffShare.deleteMany({ where: { tenantId } });
        await tx.transaction.deleteMany({ where: { tenantId } });
        await tx.callJob.deleteMany({ where: { firmId: tenantId, status: "pending" } });
        await tx.appointment.deleteMany({ where: { tenantId } });
        await tx.appointmentGroup.deleteMany({ where: { tenantId } });
        const notesRes = await tx.customerNote.deleteMany({ where: { tenantId } });
        const custRes = await tx.customer.deleteMany({ where: { tenantId } });
        deletedCounts.customer_notes = notesRes.count;
        deletedCounts.customers = custRes.count;
      }

      await logActivity(
        {
          tenantId,
          actorId: user.id,
          actorName: user.fullName,
          actorRole: user.role,
          action: "data_deleted",
          targetType: "tenant_data",
          targetId: tenantId,
          targetLabel: user.tenant!.name,
          description: `Toplu veri temizleme gerçekleştirildi (${Array.from(selected).join(", ")}).`,
          metadata: {
            categories: Array.from(selected),
            deletedCounts,
          },
        },
        tx
      );
    });

    revalidatePath("/data-management");
    revalidatePath("/customers");
    revalidatePath("/appointments");
    revalidatePath("/analytics");
    revalidatePath("/");

    return { ok: true, deletedCounts };
  } catch (err) {
    console.error("[wipeTenantDataAction]", err);
    return {
      ok: false,
      error: "Veri temizleme işlemi sırasında bir hata oluştu.",
    };
  }
}
