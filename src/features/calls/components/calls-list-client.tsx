"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Download,
  Loader2,
  PhoneCall,
  PhoneOff,
  Radio,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SectionCard } from "@/components/ui-kit/section-card";
import { StatusBadge } from "@/components/ui-kit/status-badge";
import { useLiveEvents } from "@/hooks/use-live-events";
import {
  CALL_STATUS_LABELS,
  callTitle,
  formatDateTimeTR,
  formatDurationTR,
  formatPhoneTR,
  OUTCOME_LABELS,
  todayKeyTR,
  type Call,
  type Queue,
} from "@/lib/santral/scenario";
import { CallDetailSheet, statusTone } from "./call-detail-sheet";

export function CallsListClient() {
  const searchParams = useSearchParams();
  const [calls, setCalls] = React.useState<Call[]>([]);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Live + Queue
  const [liveCalls, setLiveCalls] = React.useState<Call[]>([]);
  const [queue, setQueue] = React.useState<Queue | null>(null);

  // Filters (initialized from URL query so drill-down links from /calls/reports work immediately)
  const [dateFrom, setDateFrom] = React.useState(() => {
    const fromParam = searchParams.get("date_from");
    if (fromParam) return fromParam;
    const d = new Date(Date.now() - 14 * 86_400_000);
    return todayKeyTR(d.getTime());
  });
  const [dateTo, setDateTo] = React.useState(
    () => searchParams.get("date_to") || todayKeyTR()
  );
  const [status, setStatus] = React.useState(
    () => searchParams.get("status") || "all"
  );
  const [outcome, setOutcome] = React.useState(
    () => searchParams.get("outcome") || "all"
  );
  const [keyFilter, setKeyFilter] = React.useState(
    () => searchParams.get("key") || "all"
  );
  const [direction, setDirection] = React.useState(
    () => searchParams.get("direction") || "all"
  );
  const [phone, setPhone] = React.useState(
    () => searchParams.get("phone") || ""
  );
  const [q, setQ] = React.useState(() => searchParams.get("q") || "");

  const [selectedCallId, setSelectedCallId] = React.useState<string | null>(null);

  // "Daha Fazla Yükle" kullanıldıysa anlık tazeleme eski satırları ve sayfa imini korur
  const extendedRef = React.useRef(false);

  const buildParams = React.useCallback(
    (cursor?: string) => {
      const p = new URLSearchParams();
      if (dateFrom) p.set("date_from", dateFrom);
      if (dateTo) p.set("date_to", dateTo);
      if (status !== "all") p.set("status", status);
      if (outcome !== "all") p.set("outcome", outcome);
      if (keyFilter !== "all") p.set("key", keyFilter);
      if (direction !== "all") p.set("direction", direction);
      if (phone.trim()) p.set("phone", phone.trim());
      if (q.trim()) p.set("q", q.trim());
      if (cursor) p.set("cursor", cursor);
      p.set("limit", "50");
      return p;
    },
    [dateFrom, dateTo, status, outcome, keyFilter, direction, phone, q]
  );

  const fetchCalls = React.useCallback(
    async (cursor?: string) => {
      extendedRef.current = Boolean(cursor);
      if (cursor) setLoadingMore(true);
      else setLoading(true);
      try {
        const res = await fetch(`/api/santral/calls?${buildParams(cursor).toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          setError(data.error ?? "Arama bilgisi şu an alınamıyor.");
          return;
        }
        setError(null);
        setCalls((prev) => (cursor ? [...prev, ...(data.data ?? [])] : (data.data ?? [])));
        setNextCursor(data.next_cursor ?? null);
      } catch {
        setError("Arama bilgisi şu an alınamıyor.");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [buildParams]
  );

  /** Ekrandaki listeyi yerinden oynatmadan tazeler; "Daha Fazla Yükle" ile gelen satırlar kalır. */
  const refreshCalls = React.useCallback(async () => {
    try {
      const res = await fetch(`/api/santral/calls?${buildParams().toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.ok) return;
      const fresh = (data.data ?? []) as Call[];
      const ids = new Set(fresh.map((c) => c.id));
      setCalls((prev) =>
        extendedRef.current ? [...fresh, ...prev.filter((c) => !ids.has(c.id))] : fresh
      );
      if (!extendedRef.current) setNextCursor(data.next_cursor ?? null);
    } catch {
      // arka plan tazelemesi sessiz kalır
    }
  }, [buildParams]);

  const fetchLive = React.useCallback(async () => {
    try {
      const res = await fetch("/api/santral/summary", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data.ok && data.available) {
        setLiveCalls(data.live ?? []);
        setQueue(data.queue ?? null);
      }
    } catch {
      // keep silent during background poll
    }
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => void fetchCalls(), 0);
    return () => clearTimeout(timer);
  }, [fetchCalls]);

  React.useEffect(() => {
    const initial = setTimeout(() => void fetchLive(), 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchLive();
      }
    }, 5000);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [fetchLive]);

  useLiveEvents(["calls"], () => {
    void fetchLive();
    void refreshCalls();
  });

  const handleHangup = async (callId: string) => {
    try {
      const res = await fetch(`/api/santral/calls/${encodeURIComponent(callId)}/hangup`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Arama kapatılamadı.");
        return;
      }
      toast.success("Arama kapatıldı.");
      void fetchLive();
      void fetchCalls();
    } catch {
      toast.error("Sunucuya ulaşılamadı.");
    }
  };

  const handleExportCsv = () => {
    const p = buildParams();
    p.set("format", "csv");
    const a = document.createElement("a");
    a.href = `/api/santral/calls?${p.toString()}`;
    a.download = "aramalar.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Otomatik Arama"
        title="Aramalar"
        description="Santral üzerindeki canlı aramalar, sıra durumu ve arama geçmişi."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-1.5"
              onClick={handleExportCsv}
            >
              <Download className="h-4 w-4" />
              CSV İndir
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-1.5"
              onClick={() => {
                void fetchCalls();
                void fetchLive();
              }}
            >
              <RefreshCw className="h-4 w-4" />
              Yenile
            </Button>
          </div>
        }
      />

      {queue?.blocked_message ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Arama çıkışı beklemede</AlertTitle>
          <AlertDescription>{queue.blocked_message}</AlertDescription>
        </Alert>
      ) : null}

      {/* Live & Queue Strip */}
      <div className="grid gap-4 lg:grid-cols-12">
        <SectionCard
          title="Süren Aramalar"
          description="Anlık yenilenir"
          icon={Radio}
          className="lg:col-span-7"
        >
          {liveCalls.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Şu anda aktif süren arama bulunmuyor.
            </p>
          ) : (
            <div className="space-y-2">
              {liveCalls.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/25 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-foreground">
                      {callTitle(c)}
                    </span>{" "}
                    <span className="font-mono text-muted-foreground">
                      {formatPhoneTR(c.direction === "inbound" ? c.from : c.to)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge tone={statusTone(c.status)}>
                      {CALL_STATUS_LABELS[c.status] ?? c.status}
                    </StatusBadge>
                    <Button
                      variant="destructive"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => void handleHangup(c.id)}
                    >
                      <PhoneOff className="mr-1 h-3 w-3" />
                      Kapat
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Sıra Durumu"
          description="Santralde bekleyen aramalar"
          icon={PhoneCall}
          className="lg:col-span-5"
        >
          {queue ? (
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-border/70 p-3">
                <div className="text-muted-foreground">Sırada Bekleyen</div>
                <div className="mt-1 text-xl font-semibold text-foreground tabular-nums">
                  {queue.waiting}
                </div>
              </div>
              <div className="rounded-lg border border-border/70 p-3">
                <div className="text-muted-foreground">Tahmini Bitiş</div>
                <div className="mt-1 font-medium text-foreground">
                  {queue.estimated_finish_at
                    ? formatDateTimeTR(queue.estimated_finish_at)
                    : "—"}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Sıra bilgisi şu an alınamıyor.
            </p>
          )}
        </SectionCard>
      </div>

      {/* Filters */}
      <SectionCard title="Arama Geçmişi" bodyClassName="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Başlangıç tarihi"
          />
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Bitiş tarihi"
          />
          <Input
            placeholder="Kişi adı ara..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Input
            placeholder="Telefon (en az 3 hane)"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger>
              <SelectValue placeholder="Durum" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tüm durumlar</SelectItem>
              <SelectItem value="queued">Sırada</SelectItem>
              <SelectItem value="dialing,in_progress">Aranıyor / Konuşuyor</SelectItem>
              <SelectItem value="completed">Tamamlandı</SelectItem>
              <SelectItem value="canceled">İptal edildi</SelectItem>
              <SelectItem value="expired">Süresi geçti</SelectItem>
            </SelectContent>
          </Select>
          <Select value={outcome} onValueChange={setOutcome}>
            <SelectTrigger>
              <SelectValue placeholder="Sonuç" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tüm sonuçlar</SelectItem>
              <SelectItem value="key_pressed">Tuşa bastı</SelectItem>
              <SelectItem value="answered">Açtı, tuşa basmadı</SelectItem>
              <SelectItem value="transferred">Temsilciyle görüştü</SelectItem>
              <SelectItem value="transfer_failed">Temsilci açmadı</SelectItem>
              <SelectItem value="no_answer">Açmadı</SelectItem>
              <SelectItem value="busy">Meşgul</SelectItem>
              <SelectItem value="unreachable">Ulaşılamadı</SelectItem>
              <SelectItem value="failed">Arama yapılamadı</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex gap-2">
            <Select value={keyFilter} onValueChange={setKeyFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Tuş" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm tuşlar</SelectItem>
                {["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                  <SelectItem key={d} value={d}>
                    Tuş {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={direction} onValueChange={setDirection}>
              <SelectTrigger>
                <SelectValue placeholder="Yön" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tümü</SelectItem>
                <SelectItem value="outbound">Giden</SelectItem>
                <SelectItem value="inbound">Gelen</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {error ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Aramalar yükleniyor...
          </div>
        ) : calls.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Seçilen filtrelere uygun arama kaydı bulunamadı.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tarih</TableHead>
                  <TableHead>Yön</TableHead>
                  <TableHead>Kişi</TableHead>
                  <TableHead>Telefon</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead>Sonuç / Tuş</TableHead>
                  <TableHead className="text-right">Süre</TableHead>
                  <TableHead className="text-right">Deneme</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {calls.map((c) => (
                  <TableRow
                    key={c.id}
                    className="cursor-pointer hover:bg-muted/40"
                    onClick={() => setSelectedCallId(c.id)}
                  >
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                      {formatDateTimeTR(c.started_at ?? c.created_at)}
                    </TableCell>
                    <TableCell className="text-xs">
                      {c.direction === "inbound" ? "Gelen" : "Giden"}
                    </TableCell>
                    <TableCell className="text-sm font-medium">
                      {c.contact?.name || (c.trial ? "Deneme araması" : "—")}
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">
                      {formatPhoneTR(c.direction === "inbound" ? c.from : c.to)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge tone={statusTone(c.status)}>
                        {CALL_STATUS_LABELS[c.status] ?? c.status}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {c.outcome ? (OUTCOME_LABELS[c.outcome] ?? c.outcome) : "—"}
                      {c.pressed_key ? (
                        <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                          {c.pressed_key}
                          {c.pressed_label ? ` · ${c.pressed_label}` : ""}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {formatDurationTR(c.talk_seconds)}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {c.attempts}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {nextCursor ? (
          <div className="flex justify-center pt-2">
            <Button
              variant="outline"
              size="sm"
              disabled={loadingMore}
              onClick={() => void fetchCalls(nextCursor)}
            >
              {loadingMore ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Daha Fazla Yükle
            </Button>
          </div>
        ) : null}
      </SectionCard>

      <CallDetailSheet
        callId={selectedCallId}
        onClose={() => setSelectedCallId(null)}
        onUpdated={() => {
          void fetchCalls();
          void fetchLive();
        }}
      />
    </div>
  );
}
