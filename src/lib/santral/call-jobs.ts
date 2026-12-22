// Server-only Santral call_jobs orchestration ported cleanly to Prisma (Bölüm 6.2).
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import {
  invalidateFirmCache,
  isSantralConfigured,
  listEvents,
  santral,
  SantralError,
} from "./client";
import {
  callResult,
  type Call,
  type CallRequest,
  type Result,
  type SantralEvent,
} from "./scenario";

type TxClient = Prisma.TransactionClient;

const FINAL = ["completed", "canceled", "expired"];

// Optional callback registered by appointment-calls.ts to break circular imports cleanly.
const globalForHooks = globalThis as unknown as {
  __santralClearCallingHours?: (firmId: string) => void;
};

export function registerClearCallingHoursHook(fn: (firmId: string) => void): void {
  globalForHooks.__santralClearCallingHours = fn;
}

/** Aynı external_id ikinci kez gelirse yeni satır açılmaz. */
export async function enqueueCall(
  tx: TxClient,
  firmId: string,
  refType: string,
  refId: string,
  call: CallRequest,
  sendAt = new Date()
): Promise<void> {
  await tx.$executeRaw`
    INSERT INTO call_jobs (firm_id, ref_type, ref_id, external_id, payload, expires_at, send_at)
    VALUES (${firmId}, ${refType}, ${refId}, ${call.external_id}, ${JSON.stringify(call)}::jsonb, ${call.expires_at}::timestamptz, ${sendAt}::timestamptz)
    ON CONFLICT (firm_id, external_id) DO NOTHING
  `;
}

/**
 * Bir iş için istenen aramayı kurar.
 * call null: arama artık gerekmiyor, bekleyen/sıradaki aramalar iptal edilir.
 * Henüz gönderilmemiş arama yeni metinle güncellenir; santrale gönderilmiş olan olduğu gibi kalır.
 */
export async function upsertCall(
  firmId: string,
  refType: string,
  refId: string,
  call: CallRequest | null,
  sendAt = new Date()
): Promise<void> {
  const base = call?.external_id ?? null;
  await cancelCalls(firmId, refType, refId, base ?? undefined);
  if (!call || !base) return;

  const prefix = `${base}-%`;
  const rows = await db.$queryRaw<
    { external_id: string; status: string; call_status: string | null }[]
  >`
    SELECT external_id, status, call_status
    FROM call_jobs
    WHERE firm_id = ${firmId}
      AND (external_id = ${base} OR external_id LIKE ${prefix})
    ORDER BY id DESC
    LIMIT 1
  `;

  const last = rows[0];
  if (
    last &&
    (last.status === "sent" ||
      (last.status === "done" && last.call_status !== "canceled"))
  ) {
    return;
  }

  // Santralde iptal edilmiş ya da hata almış bir kimlik yeniden kullanılamaz: sonuna ek alır
  const id =
    !last || last.status === "pending"
      ? (last?.external_id ?? base)
      : `${base}-${Date.now().toString(36)}`;

  const payload = { ...call, external_id: id };

  await db.$executeRaw`
    INSERT INTO call_jobs (firm_id, ref_type, ref_id, external_id, payload, expires_at, send_at)
    VALUES (${firmId}, ${refType}, ${refId}, ${id}, ${JSON.stringify(payload)}::jsonb, ${call.expires_at}::timestamptz, ${sendAt}::timestamptz)
    ON CONFLICT (firm_id, external_id) DO UPDATE
      SET payload = EXCLUDED.payload,
          expires_at = EXCLUDED.expires_at,
          send_at = EXCLUDED.send_at
      WHERE call_jobs.status = 'pending'
  `;
}

/** İş sonucunu randevuya ve müşteriye uygular. Aynı transaction içinde bir kez çalışır. */
async function onResult(
  tx: TxClient,
  firmId: string,
  refType: string,
  refId: string,
  r: Result,
  call: Call
): Promise<void> {
  if (refType !== "randevu") return;

  if (r.action === "opt_out" && call.to) {
    const normalized = normalizePhone(call.to);
    if (normalized) {
      await tx.customer.updateMany({
        where: { tenantId: firmId, phoneNormalized: normalized },
        data: { noCalls: true },
      });
    }
    return;
  }

  if (r.action === "confirm") {
    const updated = await tx.appointment.updateMany({
      where: { tenantId: firmId, groupId: refId, status: "PENDING" },
      data: {
        status: "CONFIRMED",
        confirmedAt: new Date(),
        confirmationMethod: "PBX_DTMF",
      },
    });
    if (updated.count > 0) {
      await tx.activityLog.create({
        data: {
          tenantId: firmId,
          actorId: "system:santral",
          actorName: "Otomatik Arama",
          actorRole: "SYSTEM",
          action: "appointment_confirmed",
          targetType: "appointment_group",
          targetId: refId,
          targetLabel: call.contact?.name || call.to || refId,
          description: `Randevu telefon teyidi ile onaylandı (tuş: ${call.pressed_key ?? "—"}).`,
          metadata: {
            callId: call.id,
            pressedKey: call.pressed_key,
            outcome: call.outcome,
          },
        },
      });
    }
    return;
  }

  if (r.action === "cancel") {
    const legs = await tx.appointment.findMany({
      where: {
        tenantId: firmId,
        groupId: refId,
        status: { in: ["PENDING", "CONFIRMED"] },
      },
      select: {
        id: true,
        customerId: true,
        customerName: true,
        date: true,
        startTime: true,
      },
      orderBy: { legIndex: "asc" },
    });

    if (legs.length === 0) return;

    await tx.appointment.updateMany({
      where: {
        tenantId: firmId,
        groupId: refId,
        status: { in: ["PENDING", "CONFIRMED"] },
      },
      data: {
        status: "CANCELLED",
        cancelledReason: "Hasta telefonla iptal etti",
      },
    });

    const first = legs[0];
    await tx.customer.update({
      where: { id: first.customerId },
      data: { cancelCount: { increment: 1 } },
    });

    await tx.notification.create({
      data: {
        tenantId: firmId,
        type: "APPOINTMENT_CANCELLED",
        groupId: refId,
        title: "Randevu telefonla iptal edildi",
        message: `${first.customerName} — ${first.date} ${first.startTime} randevusunu otomatik aramada iptal etti.`,
        metadata: {
          callId: call.id,
          pressedKey: call.pressed_key,
          source: "santral_dtmf",
        },
        status: "UNREAD",
      },
    });

    await tx.activityLog.create({
      data: {
        tenantId: firmId,
        actorId: "system:santral",
        actorName: "Otomatik Arama",
        actorRole: "SYSTEM",
        action: "appointment_cancelled",
        targetType: "appointment_group",
        targetId: refId,
        targetLabel: first.customerName,
        description: `${first.date} ${first.startTime} randevusu telefon teyidinde müşteri tarafından iptal edildi.`,
        metadata: {
          callId: call.id,
          pressedKey: call.pressed_key,
          outcome: call.outcome,
        },
      },
    });
  }
  // callback ve reschedule için ayrıca işlem gerekmez: "Geri aranacaklar" ekranı call_jobs tablosundan okur.
}

/** Santralden gelen arama kaydını işe yazar. Webhook, pullEvents ve gönderme cevabı hep buradan geçer. */
export async function applyCall(
  tx: TxClient,
  firmId: string,
  call: Call
): Promise<void> {
  if (!call.external_id) return;

  const updated = await tx.$queryRaw<
    { ref_type: string; ref_id: string; status: string }[]
  >`
    UPDATE call_jobs
    SET call_id = ${call.id},
        call_status = ${call.status},
        outcome = ${call.outcome},
        pressed_key = ${call.pressed_key},
        call_updated_at = ${call.updated_at}::timestamptz,
        status = CASE WHEN ${call.status} = ANY(${FINAL}::text[]) THEN 'done' ELSE 'sent' END,
        error_code = NULL,
        error_message = NULL
    WHERE firm_id = ${firmId}
      AND external_id = ${call.external_id}
      AND status <> 'done'
      AND (call_updated_at IS NULL OR call_updated_at <= ${call.updated_at}::timestamptz)
    RETURNING ref_type, ref_id, status
  `;

  const job = updated[0];
  if (job?.status !== "done") return;

  const result = callResult(call);
  await tx.$executeRaw`
    UPDATE call_jobs
    SET result = ${result.action}, result_text = ${result.text}
    WHERE firm_id = ${firmId} AND external_id = ${call.external_id}
  `;

  await onResult(tx, firmId, job.ref_type, job.ref_id, result, call);
}

/** Bekleyen işleri santrale gönderir. Dakikada bir çalışır. */
export async function sendPendingCalls(): Promise<{ sent: number; failed: number }> {
  if (!isSantralConfigured()) return { sent: 0, failed: 0 };

  await db.$executeRaw`
    UPDATE call_jobs
    SET status = 'error',
        error_code = 'EXPIRED_LOCALLY',
        error_message = 'Zamanı geçtiği için gönderilmedi.'
    WHERE status = 'pending' AND expires_at <= now()
  `;

  const firms = await db.$queryRaw<{ firm_id: string }[]>`
    SELECT DISTINCT firm_id
    FROM call_jobs
    WHERE status = 'pending' AND send_at <= now()
  `;

  let sent = 0;
  let failed = 0;

  for (const { firm_id } of firms) {
    try {
      await db.$transaction(
        async (tx) => {
          const rows = await tx.$queryRaw<{ id: bigint; payload: CallRequest }[]>`
            SELECT id, payload
            FROM call_jobs
            WHERE status = 'pending' AND send_at <= now() AND firm_id = ${firm_id}
            ORDER BY payload->>'scheduled_at' NULLS FIRST, id
            LIMIT 200
            FOR UPDATE SKIP LOCKED
          `;

          if (rows.length === 0) return;

          const { results } = await santral(firm_id).createCalls(
            rows.map((r) => r.payload)
          );

          for (let i = 0; i < results.length; i++) {
            const r = results[i];
            if (r.call) {
              await applyCall(tx, firm_id, r.call);
              sent++;
            } else if (r.error && r.error.code !== "SUBSCRIBER_SUSPENDED") {
              await tx.$executeRaw`
                UPDATE call_jobs
                SET status = 'error',
                    error_code = ${r.error.code},
                    error_message = ${r.error.message}
                WHERE id = ${rows[i].id}
              `;
              failed++;
            }
          }
          invalidateFirmCache(firm_id);
        },
        { timeout: 25_000 }
      );
    } catch (e) {
      // Santrale ulaşılamadı: satırlar 'pending' kalır, sonraki turda aynı external_id ile yeniden gider
      console.error(
        "[santral] sendPendingCalls",
        firm_id,
        e instanceof SantralError ? e.code : e instanceof Error ? e.message : "unknown"
      );
    }
  }

  return { sent, failed };
}

/** İşin aramalarını iptal eder. keep: bu kimlikle (ve ekli hâlleriyle) açılmış arama kalır. */
export async function cancelCalls(
  firmId: string,
  refType: string,
  refId: string,
  keep?: string
): Promise<void> {
  const keepPrefix = keep ? `${keep}-%` : null;

  if (keep && keepPrefix) {
    await db.$executeRaw`
      DELETE FROM call_jobs
      WHERE firm_id = ${firmId}
        AND ref_type = ${refType}
        AND ref_id = ${refId}
        AND status = 'pending'
        AND NOT (external_id = ${keep} OR external_id LIKE ${keepPrefix})
    `;
  } else {
    await db.$executeRaw`
      DELETE FROM call_jobs
      WHERE firm_id = ${firmId}
        AND ref_type = ${refType}
        AND ref_id = ${refId}
        AND status = 'pending'
    `;
  }

  const sentRows =
    keep && keepPrefix
      ? await db.$queryRaw<{ call_id: string | null }[]>`
          SELECT call_id
          FROM call_jobs
          WHERE firm_id = ${firmId}
            AND ref_type = ${refType}
            AND ref_id = ${refId}
            AND status = 'sent'
            AND NOT (external_id = ${keep} OR external_id LIKE ${keepPrefix})
        `
      : await db.$queryRaw<{ call_id: string | null }[]>`
          SELECT call_id
          FROM call_jobs
          WHERE firm_id = ${firmId}
            AND ref_type = ${refType}
            AND ref_id = ${refId}
            AND status = 'sent'
        `;

  if (!isSantralConfigured()) return;

  for (const r of sentRows) {
    if (!r.call_id) continue;
    try {
      const canceled = await santral(firmId).cancelCall(r.call_id);
      await db.$transaction((tx) => applyCall(tx, firmId, canceled));
    } catch (e) {
      if (
        !(
          e instanceof SantralError &&
          ["CALL_NOT_CANCELABLE", "NOT_FOUND"].includes(e.code)
        )
      ) {
        console.error(
          "[santral] cancelCalls",
          firmId,
          r.call_id,
          e instanceof SantralError ? e.code : "unknown"
        );
      }
    }
  }
}

/** Tek bir olayı bir kez işler. false: olay daha önce işlenmiş. */
export async function processEvent(ev: SantralEvent): Promise<boolean> {
  if (ev.type === "webhook.test") {
    return true;
  }

  return db.$transaction(
    async (tx) => {
      const first = await tx.$queryRaw<{ event_id: string }[]>`
        INSERT INTO santral_events (event_id)
        VALUES (${ev.id})
        ON CONFLICT (event_id) DO NOTHING
        RETURNING event_id
      `;

      if (first.length === 0) {
        return false;
      }

      if (!ev.subscriber_id) {
        return true;
      }

      const firmId = ev.subscriber_id;

      // usage.low and usage.exhausted are intentionally ignored per product requirement
      // (customers buy and monitor minutes directly on NetGSM).
      if (ev.type === "usage.low" || ev.type === "usage.exhausted") {
        return true;
      }

      if (ev.data?.call) {
        await applyCall(tx, firmId, ev.data.call);
        invalidateFirmCache(firmId);
      }

      if (ev.type === "contact.opted_out" && ev.data?.contact?.phone) {
        const normalized = normalizePhone(ev.data.contact.phone);
        if (normalized) {
          await tx.customer.updateMany({
            where: { tenantId: firmId, phoneNormalized: normalized },
            data: { noCalls: true },
          });
        }
      }

      if (ev.type === "line.updated" && ev.data?.line) {
        const line = ev.data.line;
        if (line.status === "rejected" || line.status === "no_response") {
          const tenantExists = await tx.tenant.findUnique({
            where: { id: firmId },
            select: { id: true },
          });
          if (tenantExists) {
            await tx.notification.create({
              data: {
                tenantId: firmId,
                type: "LINE_DISCONNECTED",
                title: "Telefon numarası bağlantısı koptu",
                message:
                  line.status_message ||
                  `${line.phone_number} hattının bağlantısı kesildi. Ayarlar > Telefon Numarası ekranını kontrol edin.`,
                metadata: {
                  lineId: line.id,
                  phoneNumber: line.phone_number,
                  status: line.status,
                },
                status: "UNREAD",
              },
            });
          }
        }
      }

      if (ev.type === "subscriber.updated") {
        globalForHooks.__santralClearCallingHours?.(firmId);
        invalidateFirmCache(firmId);
      }

      return true;
    },
    { timeout: 15_000 }
  );
}

/** Webhook kaçarsa diye olayları çeker. Canlıda 5 dk, geliştirmede 3 sn. */
export async function pullEvents(): Promise<{ processed: number }> {
  if (!isSantralConfigured()) return { processed: 0 };

  const stateRows = await db.$queryRaw<{ last_event_id: string | null }[]>`
    SELECT last_event_id FROM santral_state WHERE id = 1
  `;
  let after: string | null = stateRows[0]?.last_event_id ?? null;
  let processed = 0;

  for (;;) {
    let data: SantralEvent[];
    try {
      data = (await listEvents(after)).data;
    } catch (e) {
      if (after && e instanceof SantralError && e.code === "NOT_FOUND") {
        after = null;
        continue;
      }
      throw e;
    }

    for (const ev of data) {
      const ok = await processEvent(ev);
      if (ok) processed++;
      after = ev.id;
    }

    if (data.length > 0 && after) {
      await db.$executeRaw`
        INSERT INTO santral_state (id, last_event_id)
        VALUES (1, ${after})
        ON CONFLICT (id) DO UPDATE SET last_event_id = EXCLUDED.last_event_id
      `;
    }

    if (data.length < 200) {
      return { processed };
    }
  }
}

/** Süresi geçtiği hâlde sonucu gelmeyen işleri santrale sorar. Saatte bir çalışır. */
export async function reconcileCalls(): Promise<{ checked: number }> {
  if (!isSantralConfigured()) return { checked: 0 };

  const rows = await db.$queryRaw<{ firm_id: string; call_id: string | null }[]>`
    SELECT firm_id, call_id
    FROM call_jobs
    WHERE status = 'sent'
      AND call_id IS NOT NULL
      AND expires_at < now() - interval '2 hours'
    ORDER BY expires_at
    LIMIT 100
  `;

  let checked = 0;
  for (const r of rows) {
    if (!r.call_id) continue;
    try {
      const call = await santral(r.firm_id).call(r.call_id);
      await db.$transaction((tx) => applyCall(tx, r.firm_id, call));
      checked++;
    } catch (e) {
      if (e instanceof SantralError && e.code === "NOT_FOUND") {
        await db.$executeRaw`
          UPDATE call_jobs
          SET status = 'error',
              error_code = 'NOT_FOUND',
              error_message = 'Arama kaydı santralde yok.'
          WHERE firm_id = ${r.firm_id} AND call_id = ${r.call_id}
        `;
      } else {
        console.error(
          "[santral] reconcileCalls",
          r.firm_id,
          r.call_id,
          e instanceof SantralError ? e.code : "unknown"
        );
      }
    }
  }

  return { checked };
}

/** 60 günden eski santral_events kayıtlarını temizler. Günde bir çalışır. */
export async function cleanupOldSantralEvents(): Promise<number> {
  const deleted = await db.$executeRaw`
    DELETE FROM santral_events
    WHERE received_at < now() - interval '60 days'
  `;
  return Number(deleted);
}
