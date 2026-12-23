// Server-only Santral call_jobs orchestration ported cleanly to Prisma (Bölüm 6.2).
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { publishLive, type LiveTopic } from "@/lib/live";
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
  formatTimeTR,
  OUTCOME_LABELS,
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
 * Henüz gönderilmemiş arama yeni metinle güncellenir. Santralde sırada bekleyen arama, telefonu, metni ya da
 * tuşları değiştiyse iptal edilip yenisi kurulur; başlamış ya da bitmiş arama olduğu gibi kalır.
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
    {
      external_id: string;
      status: string;
      call_id: string | null;
      call_status: string | null;
      result_text: string | null;
      payload: CallRequest;
    }[]
  >`
    SELECT external_id, status, call_id, call_status, result_text, payload
    FROM call_jobs
    WHERE firm_id = ${firmId}
      AND (external_id = ${base} OR external_id LIKE ${prefix})
    ORDER BY id DESC
    LIMIT 1
  `;

  const last = rows[0];
  if (last?.status === "sent") {
    // Arama yeniden isteniyor: daha önce iletilememiş bir iptal varsa artık geçersiz
    await db.$executeRaw`
      UPDATE call_jobs SET cancel_requested_at = NULL
      WHERE firm_id = ${firmId} AND external_id = ${last.external_id} AND status = 'sent'
    `;
    const replaced =
      last.call_status === "queued" &&
      last.call_id !== null &&
      // Bir kez aranıp açmayan kişi yalnız numarası değişince baştan aranır (result_text o denemenin sonucudur)
      (last.payload.to !== call.to ||
        (last.result_text === null && !sameCall(last.payload, call))) &&
      (await tryCancel(firmId, last.call_id)) === "canceled";
    if (!replaced) return;
    last.status = "done";
    last.call_status = "canceled";
  }
  if (
    last &&
    last.status === "done" &&
    last.call_status !== "canceled"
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
  if (sendAt.getTime() <= Date.now()) kickPendingCalls();
}

/** Kişinin duyacağı arama aynı mı? Saat farkları sayılmaz, yoksa her yeniden planlamada arama baştan kurulurdu. */
function sameCall(a: CallRequest, b: CallRequest): boolean {
  const keys = (c: CallRequest) =>
    JSON.stringify(
      Object.entries(c.keys ?? {})
        .sort(([x], [y]) => x.localeCompare(y))
        .map(([k, v]) => [k, v.action, v.label ?? "", v.reply ?? "", v.to ?? ""])
    );
  return (
    a.to === b.to && a.message.text === b.message.text && keys(a) === keys(b)
  );
}

const globalForKick = globalThis as unknown as {
  __santralKick?: ReturnType<typeof setTimeout>;
};

/** Zamanı gelmiş iş varsa sıradaki turu beklemeden gönderir. */
function kickPendingCalls(): void {
  if (globalForKick.__santralKick) return;
  globalForKick.__santralKick = setTimeout(() => {
    globalForKick.__santralKick = undefined;
    void sendPendingCalls().catch((err: unknown) => {
      console.error("[santral] kickPendingCalls", err instanceof Error ? err.message : err);
    });
  }, 200);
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

/** Açılmayan denemeden sonra yeniden sıraya giren arama için: "1. deneme: Açmadı, 15:12 sonrası yeniden aranacak" */
function retryText(call: Call): string | null {
  if (call.status !== "queued" || call.attempts < 1) return null;
  const outcome = call.last_outcome ? OUTCOME_LABELS[call.last_outcome] : "Ulaşılamadı";
  const next = call.next_attempt_at
    ? `${formatTimeTR(call.next_attempt_at)} sonrası yeniden aranacak`
    : "yeniden aranacak";
  return `${call.attempts}. deneme: ${outcome}, ${next}`;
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
        result_text = ${retryText(call)},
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

// Santralin kabul etmediği firma her turda yeniden denenmez
const firmBackoff = new Map<string, number>();

/** Bekleyen işleri santrale gönderir. Birkaç saniyede bir ve yeni iş eklenince çalışır. */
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
    if ((firmBackoff.get(firm_id) ?? 0) > Date.now()) continue;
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
        // Santral yoğunsa istek yeniden denenir; süre isteğin en uzun hâlinden uzun olmalı
        { timeout: 60_000, maxWait: 5_000 }
      );
      firmBackoff.delete(firm_id);
      publishLive(firm_id, "calls", "appointments");
    } catch (e) {
      firmBackoff.set(firm_id, Date.now() + 15_000);
      if (e instanceof SantralError && e.code === "NOT_FOUND") {
        // Firma santralde henüz yok: günlük eşitleme beklenmez, şimdi kurulur
        const { syncFirmByTenantId } = await import("./sync-firm");
        const res = await syncFirmByTenantId(firm_id);
        if (res.synced) firmBackoff.delete(firm_id);
      }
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

  // İptal isteği önce yazılır: santrale şu an ulaşılamasa bile retryCancels tamamlar
  const sentRows =
    keep && keepPrefix
      ? await db.$queryRaw<{ call_id: string | null }[]>`
          UPDATE call_jobs
          SET cancel_requested_at = now()
          WHERE firm_id = ${firmId}
            AND ref_type = ${refType}
            AND ref_id = ${refId}
            AND status = 'sent'
            AND NOT (external_id = ${keep} OR external_id LIKE ${keepPrefix})
          RETURNING call_id
        `
      : await db.$queryRaw<{ call_id: string | null }[]>`
          UPDATE call_jobs
          SET cancel_requested_at = now()
          WHERE firm_id = ${firmId}
            AND ref_type = ${refType}
            AND ref_id = ${refId}
            AND status = 'sent'
          RETURNING call_id
        `;

  if (!isSantralConfigured()) return;

  for (const r of sentRows) {
    if (r.call_id) await tryCancel(firmId, r.call_id);
  }
}

/** busy: arama şu an sürüyor ya da bitmiş. failed: santrale ulaşılamadı, sonra yeniden denenir. */
async function tryCancel(
  firmId: string,
  callId: string
): Promise<"canceled" | "busy" | "failed"> {
  try {
    const canceled = await santral(firmId).cancelCall(callId);
    await db.$transaction((tx) => applyCall(tx, firmId, canceled));
    invalidateFirmCache(firmId);
    publishLive(firmId, "calls");
    return "canceled";
  } catch (e) {
    if (
      e instanceof SantralError &&
      ["CALL_NOT_CANCELABLE", "NOT_FOUND"].includes(e.code)
    ) {
      return "busy";
    }
    console.error(
      "[santral] cancelCall",
      firmId,
      callId,
      e instanceof SantralError ? e.code : e instanceof Error ? e.message : "unknown"
    );
    return "failed";
  }
}

/** İptali santrale iletilememiş ya da iptal istendiğinde çalmakta olan aramaları yeniden iptal eder. */
export async function retryCancels(): Promise<{ canceled: number }> {
  if (!isSantralConfigured()) return { canceled: 0 };
  const rows = await db.$queryRaw<{ firm_id: string; call_id: string }[]>`
    SELECT firm_id, call_id
    FROM call_jobs
    WHERE status = 'sent'
      AND cancel_requested_at IS NOT NULL
      AND call_id IS NOT NULL
      AND (call_status IS NULL OR call_status = 'queued')
    ORDER BY cancel_requested_at
    LIMIT 20
  `;
  let canceled = 0;
  for (const r of rows) {
    const res = await tryCancel(r.firm_id, r.call_id);
    if (res === "canceled") canceled++;
    if (res === "failed") break;
  }
  return { canceled };
}

/** Tek bir olayı bir kez işler. false: olay daha önce işlenmiş. */
export async function processEvent(ev: SantralEvent): Promise<boolean> {
  if (ev.type === "webhook.test") {
    return true;
  }

  const topics = new Set<LiveTopic>();
  const processed = await db.$transaction(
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
        topics.add("calls").add("appointments");
        // Tuşla iptal bildirim de üretir
        if (ev.type === "call.completed") topics.add("notifications");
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
            topics.add("notifications");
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
  // Kayıt kesinleşmeden duyurulursa ekran eski hâli okur
  if (processed && ev.subscriber_id) publishLive(ev.subscriber_id, ...topics);
  return processed;
}

/** Webhook kaçarsa diye olayları çeker. Canlıda 15 sn, geliştirmede 3 sn. */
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

/** Süresi geçtiği hâlde sonucu gelmeyen ve uzun süredir "aranıyor" görünen işleri santrale sorar. Dakikada bir çalışır. */
export async function reconcileCalls(): Promise<{ checked: number }> {
  if (!isSantralConfigured()) return { checked: 0 };

  const rows = await db.$queryRaw<{ firm_id: string; call_id: string | null }[]>`
    SELECT firm_id, call_id
    FROM call_jobs
    WHERE status = 'sent'
      AND call_id IS NOT NULL
      AND (
        expires_at < now() - interval '10 minutes'
        OR (call_status IN ('dialing', 'in_progress') AND call_updated_at < now() - interval '2 minutes')
      )
    ORDER BY expires_at
    LIMIT 100
  `;

  let checked = 0;
  for (const r of rows) {
    if (!r.call_id) continue;
    try {
      const call = await santral(r.firm_id).call(r.call_id);
      await db.$transaction((tx) => applyCall(tx, r.firm_id, call));
      if (FINAL.includes(call.status)) {
        publishLive(r.firm_id, "calls", "appointments", "notifications");
      }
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
