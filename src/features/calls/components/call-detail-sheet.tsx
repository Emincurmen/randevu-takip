"use client";

import * as React from "react";
import { Loader2, PhoneOff, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useLiveEvents } from "@/hooks/use-live-events";
import { StatusBadge, type StatusTone } from "@/components/ui-kit/status-badge";
import {
  CALL_STATUS_LABELS,
  CALL_STEP_LABELS,
  callTitle,
  formatDateTimeTR,
  formatDurationTR,
  formatPhoneTR,
  formatTimeTR,
  OUTCOME_LABELS,
  type Call,
  type CallStep,
} from "@/lib/santral/scenario";

type CallDetail = Call & { events: CallStep[] };

export function statusTone(status: string): StatusTone {
  if (status === "completed") return "success";
  if (status === "dialing" || status === "in_progress") return "info";
  if (status === "queued") return "warning";
  if (status === "canceled" || status === "expired") return "neutral";
  return "neutral";
}

interface CallDetailSheetProps {
  callId: string | null;
  onClose: () => void;
  onUpdated?: () => void;
}

export function CallDetailSheet({
  callId,
  onClose,
  onUpdated,
}: CallDetailSheetProps) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [call, setCall] = React.useState<CallDetail | null>(null);
  const [acting, setActing] = React.useState(false);

  const load = React.useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/santral/calls/${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Arama detayı alınamadı.");
        return;
      }
      setCall(data.call);
    } catch {
      setError("Arama bilgisi şu an alınamıyor.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!callId) {
      return;
    }
    let cancelled = false;
    const id = callId;
    async function run() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/santral/calls/${encodeURIComponent(id)}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok || !data.ok) {
          setError(data.error ?? "Arama detayı alınamadı.");
          return;
        }
        setCall(data.call);
      } catch {
        if (!cancelled) setError("Arama bilgisi şu an alınamıyor.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    const timer = setTimeout(() => void run(), 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [callId]);

  /** Açık detayı yükleniyor göstergesi olmadan tazeler. */
  const refresh = React.useCallback(async () => {
    if (!callId) return;
    try {
      const res = await fetch(`/api/santral/calls/${encodeURIComponent(callId)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        // Bu sırada başka arama açıldıysa geç gelen cevap onun üstüne yazmaz
        setCall((prev) => (prev && prev.id !== data.call.id ? prev : data.call));
      }
    } catch {
      // geçici kopukluk: bir sonraki tazeleme dener
    }
  }, [callId]);

  // Arama sürerken adımlar saniyesinde görünsün
  const liveStatus = call && call.id === callId ? call.status : null;
  React.useEffect(() => {
    if (liveStatus !== "queued" && liveStatus !== "dialing" && liveStatus !== "in_progress") {
      return;
    }
    const timer = setInterval(
      () => {
        if (document.visibilityState === "visible") void refresh();
      },
      liveStatus === "queued" ? 3000 : 1000
    );
    return () => clearInterval(timer);
  }, [liveStatus, refresh]);
  useLiveEvents(["calls"], () => void refresh());

  const handleAction = async (kind: "cancel" | "hangup") => {
    if (!call) return;
    setActing(true);
    try {
      const res = await fetch(
        `/api/santral/calls/${encodeURIComponent(call.id)}/${kind}`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "İşlem gerçekleştirilemedi.");
        return;
      }
      toast.success(kind === "cancel" ? "Arama iptal edildi." : "Arama kapatıldı.");
      await load(call.id);
      onUpdated?.();
    } catch {
      toast.error("Sunucuya ulaşılamadı.");
    } finally {
      setActing(false);
    }
  };

  return (
    <Sheet open={Boolean(callId)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Arama Detayı</SheetTitle>
          <SheetDescription>
            {call
              ? `${callTitle(call)} · ${formatPhoneTR(
                  call.direction === "inbound" ? call.from : call.to
                )}`
              : "Santral adım geçmişi ve arama bilgileri"}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-5 px-1">
          {loading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Yükleniyor...
            </div>
          ) : error ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : call ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/25 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone={statusTone(call.status)}>
                    {CALL_STATUS_LABELS[call.status] ?? call.status}
                  </StatusBadge>
                  <span className="text-xs text-muted-foreground">
                    {call.direction === "inbound" ? "Gelen" : "Giden"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {call.status === "queued" ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={acting}
                      onClick={() => void handleAction("cancel")}
                    >
                      <XCircle className="mr-1.5 h-3.5 w-3.5" />
                      İptal Et
                    </Button>
                  ) : null}
                  {call.status === "dialing" || call.status === "in_progress" ? (
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={acting}
                      onClick={() => void handleAction("hangup")}
                    >
                      <PhoneOff className="mr-1.5 h-3.5 w-3.5" />
                      Kapat
                    </Button>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-border/70 p-3">
                  <div className="text-muted-foreground">Sonuç</div>
                  <div className="mt-1 font-medium text-foreground">
                    {call.outcome ? (OUTCOME_LABELS[call.outcome] ?? call.outcome) : "—"}
                  </div>
                </div>
                <div className="rounded-lg border border-border/70 p-3">
                  <div className="text-muted-foreground">Basılan Tuş</div>
                  <div className="mt-1 font-medium text-foreground">
                    {call.pressed_key
                      ? `${call.pressed_key}${call.pressed_label ? ` — ${call.pressed_label}` : ""}`
                      : "—"}
                  </div>
                </div>
                <div className="rounded-lg border border-border/70 p-3">
                  <div className="text-muted-foreground">Konuşma Süresi</div>
                  <div className="mt-1 font-medium text-foreground tabular-nums">
                    {formatDurationTR(call.talk_seconds)}
                  </div>
                </div>
                <div className="rounded-lg border border-border/70 p-3">
                  <div className="text-muted-foreground">Deneme Sayısı</div>
                  <div className="mt-1 font-medium text-foreground tabular-nums">
                    {call.attempts}
                  </div>
                </div>
                <div className="rounded-lg border border-border/70 p-3">
                  <div className="text-muted-foreground">Planlanan</div>
                  <div className="mt-1 font-medium text-foreground">
                    {formatDateTimeTR(call.scheduled_at)}
                  </div>
                </div>
                <div className="rounded-lg border border-border/70 p-3">
                  <div className="text-muted-foreground">Bitiş</div>
                  <div className="mt-1 font-medium text-foreground">
                    {formatDateTimeTR(call.ended_at)}
                  </div>
                </div>
              </div>

              {call.status === "queued" && call.attempts > 0 ? (
                <p className="rounded-lg border border-border/70 bg-muted/20 p-3 text-xs text-muted-foreground">
                  {call.attempts}. deneme sonucu:{" "}
                  <strong className="text-foreground">
                    {call.last_outcome ? OUTCOME_LABELS[call.last_outcome] : "Ulaşılamadı"}
                  </strong>
                  {call.next_attempt_at
                    ? `. ${formatDateTimeTR(call.next_attempt_at)} sonrası yeniden aranacak.`
                    : ". Yeniden aranacak."}
                </p>
              ) : null}

              {call.transfer ? (
                <div className="rounded-lg border border-border/70 bg-muted/20 p-3 text-xs space-y-1">
                  <div className="font-medium text-foreground">Temsilci Aktarımı</div>
                  <p className="text-muted-foreground">
                    Hedef: {formatPhoneTR(call.transfer.to)} ·{" "}
                    {call.transfer.answered ? "Temsilci açtı" : "Temsilci açmadı"} ·{" "}
                    {formatDurationTR(call.transfer.talk_seconds)}
                  </p>
                </div>
              ) : null}

              {call.failure ? (
                <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
                  <span className="font-medium">Hata ({call.failure.code}):</span>{" "}
                  {call.failure.message}
                </div>
              ) : null}

              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Arama Adımları
                </h4>
                {call.events && call.events.length > 0 ? (
                  <ol className="relative space-y-3 border-l border-border pl-4">
                    {call.events.map((ev, idx) => (
                      <li key={`${ev.at}-${idx}`} className="relative text-xs">
                        <span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-primary" />
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-foreground">
                            {CALL_STEP_LABELS[ev.type] ?? ev.type}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                            {formatTimeTR(ev.at, true)}
                          </span>
                        </div>
                        {ev.detail ? (
                          <p className="mt-0.5 text-muted-foreground">{ev.detail}</p>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Bu arama için adım kaydı bulunmuyor.
                  </p>
                )}
              </div>
            </>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
