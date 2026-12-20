"use client";

import * as React from "react";
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  Loader2,
  Play,
  RefreshCw,
  Server,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { triggerAutoCompleteNowAction } from "@/lib/actions/admin";
import { formatDateTimeShort } from "@/lib/utils";

export interface HealthSnapshot {
  ok: boolean;
  dbStatus: "ok" | "error";
  dbLatencyMs: number;
  checkedAt: string;
  counts: {
    tenants: number;
    users: number;
    sessions: number;
    customers: number;
    appointments: number;
    transactions: number;
    notifications: number;
    activityLogs: number;
  };
  runtime: {
    nodeVersion: string;
    platform: string;
    uptimeSeconds: number;
    rssBytes: number;
    heapUsedBytes: number;
    heapTotalBytes: number;
    externalBytes: number;
  };
}

function formatBytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}g ${hours}s ${minutes}dk`;
  if (hours > 0) return `${hours}s ${minutes}dk`;
  return `${minutes}dk ${seconds % 60}sn`;
}

const COUNT_LABELS: {
  key: keyof HealthSnapshot["counts"];
  label: string;
  desc: string;
}[] = [
  { key: "tenants", label: "İşletmeler", desc: "tenants" },
  { key: "users", label: "Kullanıcılar", desc: "users" },
  { key: "sessions", label: "Aktif Oturumlar", desc: "sessions" },
  { key: "customers", label: "Müşteriler", desc: "customers" },
  { key: "appointments", label: "Randevular", desc: "appointments" },
  { key: "transactions", label: "İşlemler / Ciro", desc: "transactions" },
  { key: "notifications", label: "Bildirimler", desc: "notifications" },
  { key: "activityLogs", label: "Aktivite Logları", desc: "activityLogs" },
];

export function HealthClient({ initial }: { initial: HealthSnapshot }) {
  const [data, setData] = React.useState<HealthSnapshot>(initial);
  const [refreshing, setRefreshing] = React.useState(false);
  const [runningJob, setRunningJob] = React.useState(false);
  const [lastJobResult, setLastJobResult] = React.useState<{
    completedGroups: number;
    tenantsProcessed: number;
    ranAt: string;
  } | null>(null);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/admin/health", { cache: "no-store" });
      const json = (await res.json()) as HealthSnapshot & { error?: string };
      if (!res.ok && json.dbStatus !== "error") {
        toast.error(json.error ?? "Sağlık verisi alınamadı.");
        return;
      }
      if (json.counts && json.runtime) {
        setData(json);
      }
      toast.success("Sistem durumu güncellendi.");
    } catch {
      toast.error("Sistem durumu alınırken bağlantı hatası oluştu.");
    } finally {
      setRefreshing(false);
    }
  };

  const handleRunAutoComplete = async () => {
    setRunningJob(true);
    try {
      const res = await triggerAutoCompleteNowAction();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setLastJobResult({
        completedGroups: res.data.completedGroups,
        tenantsProcessed: res.data.tenantsProcessed,
        ranAt: new Date().toISOString(),
      });
      toast.success(
        `Otomatik tamamlama tamamlandı: ${res.data.tenantsProcessed} işletme tarandı, ${res.data.completedGroups} randevu grubu tamamlandı.`
      );
      await handleRefresh();
    } finally {
      setRunningJob(false);
    }
  };

  const heapPct = Math.min(
    100,
    Math.round(
      (data.runtime.heapUsedBytes / Math.max(1, data.runtime.heapTotalBytes)) *
        100
    )
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Sistem Sağlığı
          </h2>
          <p className="text-sm text-muted-foreground">
            PostgreSQL gecikmesi, tablo sayıları, Node.js çalışma zamanı ve arka
            plan işleri.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
          >
            {refreshing ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-1.5 h-4 w-4" />
            )}
            Yenile
          </Button>
          <Button
            onClick={() => void handleRunAutoComplete()}
            disabled={runningJob}
          >
            {runningJob ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Play className="mr-1.5 h-4 w-4" />
            )}
            Otomatik Tamamlamayı Şimdi Çalıştır
          </Button>
        </div>
      </div>

      {lastJobResult ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Son manuel çalışma ({formatDateTimeShort(lastJobResult.ranAt)}):{" "}
              <strong>{lastJobResult.tenantsProcessed}</strong> işletme tarandı,{" "}
              <strong>{lastJobResult.completedGroups}</strong> randevu grubu
              otomatik tamamlandı.
            </span>
          </div>
        </div>
      ) : null}

      {/* Core Status Row — zero border-l-4 */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              PostgreSQL Bağlantısı
            </CardTitle>
            <Database className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-center gap-2">
              {data.dbStatus === "ok" ? (
                <Badge
                  variant="outline"
                  className="gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-3 w-3" />
                  Sağlıklı
                </Badge>
              ) : (
                <Badge variant="destructive" className="gap-1">
                  <XCircle className="h-3 w-3" />
                  Hata
                </Badge>
              )}
              <span className="text-2xl font-bold tabular-nums">
                {data.dbLatencyMs} ms
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Son kontrol: {formatDateTimeShort(data.checkedAt)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Çalışma Süresi (Uptime)
            </CardTitle>
            <Server className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="text-2xl font-bold tabular-nums">
              {formatUptime(data.runtime.uptimeSeconds)}
            </div>
            <p className="text-xs text-muted-foreground">
              Node {data.runtime.nodeVersion} • {data.runtime.platform}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Bellek Kullanımı
            </CardTitle>
            <Cpu className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-bold tabular-nums">
                {formatBytes(data.runtime.heapUsedBytes)}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                / {formatBytes(data.runtime.heapTotalBytes)} Heap (%{heapPct})
              </span>
            </div>
            <Progress value={heapPct} className="h-2" />
            <p className="text-xs text-muted-foreground tabular-nums">
              RSS: {formatBytes(data.runtime.rssBytes)} • External:{" "}
              {formatBytes(data.runtime.externalBytes)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Table Row Counts */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-muted-foreground" />
            <CardTitle className="text-base">Veritabanı Tablo Sayıları</CardTitle>
          </div>
          <CardDescription>
            Tüm işletmeler genelindeki canlı kayıt sayıları
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {COUNT_LABELS.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between rounded-lg border bg-muted/25 p-3.5"
              >
                <div>
                  <p className="text-sm font-medium">{item.label}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {item.desc}
                  </p>
                </div>
                <span className="text-xl font-bold tabular-nums">
                  {data.counts[item.key].toLocaleString("tr-TR")}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
