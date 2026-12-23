"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, PhoneCall, PhoneMissed, Radio } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui-kit/section-card";
import { StatusBadge } from "@/components/ui-kit/status-badge";
import { useLiveEvents } from "@/hooks/use-live-events";
import { formatDateTimeTR, type Call, type Queue } from "@/lib/santral/scenario";

type SummaryPayload = {
  ok: boolean;
  available: boolean;
  today?: { calls: number; answered: number; transferred: number };
  live?: Call[];
  queue?: Queue;
  pendingCallbacksCount?: number;
};

export function DashboardCallSummary() {
  const [data, setData] = React.useState<SummaryPayload | null>(null);

  const load = React.useCallback(async () => {
    try {
      const res = await fetch("/api/santral/summary", { cache: "no-store" });
      const json = (await res.json()) as SummaryPayload;
      if (res.ok && json.ok) {
        setData(json);
        if (typeof json.pendingCallbacksCount === "number") {
          window.dispatchEvent(
            new CustomEvent("rt:callbacks-count", {
              detail: json.pendingCallbacksCount,
            })
          );
        }
      }
    } catch {
      setData({ ok: true, available: false });
    }
  }, []);

  React.useEffect(() => {
    const initial = setTimeout(() => void load(), 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void load();
      }
    }, 5000);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [load]);

  useLiveEvents(["calls"], () => void load());

  if (!data) return null;

  return (
    <SectionCard
      title="Otomatik Arama Özeti"
      description={
        data.available
          ? "Bugünkü santral akışı, sıra ve canlı aramalar"
          : "Santral bağlantısı şu an kurulamıyor"
      }
      icon={PhoneCall}
      action={
        <Button variant="ghost" size="sm" asChild className="h-7 gap-1 px-2 text-xs">
          <Link href="/calls">
            Aramalar
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      }
    >
      {!data.available ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/80 bg-muted/25 px-4 py-3 text-xs text-muted-foreground">
          <span>Arama bilgisi şu an alınamıyor. Diğer panel ekranlarını kullanmaya devam edebilirsiniz.</span>
          {(data.pendingCallbacksCount ?? 0) > 0 ? (
            <Button variant="outline" size="sm" asChild className="h-7 text-xs">
              <Link href="/calls/callbacks">
                <PhoneMissed className="mr-1.5 h-3.5 w-3.5" />
                {data.pendingCallbacksCount} Geri Aranacak
              </Link>
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          {data.queue?.blocked_message ? (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Arama çıkışı beklemede</AlertTitle>
              <AlertDescription className="text-xs">
                {data.queue.blocked_message}
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
              <div className="text-[11px] text-muted-foreground">Bugün Aranan</div>
              <div className="mt-0.5 text-xl font-semibold text-foreground tabular-nums">
                {data.today?.calls ?? 0}
              </div>
            </div>
            <div className="rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
              <div className="text-[11px] text-muted-foreground">Açılan</div>
              <div className="mt-0.5 text-xl font-semibold text-foreground tabular-nums">
                {data.today?.answered ?? 0}
              </div>
            </div>
            <div className="rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Radio className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                Süren / Sıra
              </div>
              <div className="mt-0.5 text-xl font-semibold text-foreground tabular-nums">
                {data.live?.length ?? 0} / {data.queue?.waiting ?? 0}
              </div>
            </div>
            <Link
              href="/calls/callbacks"
              className="rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5 transition-colors hover:bg-muted/45"
            >
              <div className="text-[11px] text-muted-foreground">Geri Aranacak</div>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="text-xl font-semibold text-foreground tabular-nums">
                  {data.pendingCallbacksCount ?? 0}
                </span>
                {(data.pendingCallbacksCount ?? 0) > 0 ? (
                  <StatusBadge tone="warning">Bekliyor</StatusBadge>
                ) : null}
              </div>
            </Link>
          </div>

          {data.queue?.estimated_finish_at ? (
            <p className="text-xs text-muted-foreground">
              Sıradaki {data.queue.waiting} aramanın tahmini bitiş zamanı:{" "}
              <strong className="text-foreground">
                {formatDateTimeTR(data.queue.estimated_finish_at)}
              </strong>
            </p>
          ) : null}
        </div>
      )}
    </SectionCard>
  );
}
